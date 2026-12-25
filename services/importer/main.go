// Standalone Go HTTP service providing POST /import to ingest a product CSV,
// convert supplied image URLs to WebP (pure Go, no CGO), upload to Backblaze B2 (S3),
// and upsert categories, brands, and products in MySQL.
package main

import (
	"bytes"
	"context"
	"crypto/sha1"
	"database/sql"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/HugoSmits86/nativewebp"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/go-sql-driver/mysql"
	"github.com/joho/godotenv"
	_ "golang.org/x/image/webp"
)

type config struct {
	Port          string
	DatabaseURL   string
	S3Endpoint    string
	S3Region      string
	S3Bucket      string
	S3AccessKey   string
	S3SecretKey   string
	S3PublicBase  string
	ImportToken   string
	MaxImageBytes int64
}

type app struct {
	cfg    config
	db     *sql.DB
	s3     *s3.Client
	client *http.Client
}

type importResult struct {
	Total    int      `json:"total"`
	Imported int      `json:"imported"`
	Skipped  int      `json:"skipped"`
	Failed   int      `json:"failed"`
	Errors   []string `json:"errors,omitempty"`
}

var (
	reNonSlug = regexp.MustCompile(`[^a-z0-9]+`)
	reHTMLTag = regexp.MustCompile(`<[^>]+>`)
	reSpaces  = regexp.MustCompile(`\s+`)
)

func loadConfig() (config, error) {
	// Load repo root .env if present (safe no-op if vars are already in env).
	_ = godotenv.Load(filepath.Join("..", "..", ".env"))
	_ = godotenv.Load(".env")

	cfg := config{
		Port:          envOr("IMPORTER_PORT", "8085"),
		DatabaseURL:   os.Getenv("DATABASE_URL"),
		S3Endpoint:    os.Getenv("S3_ENDPOINT"),
		S3Region:      envOr("S3_REGION", "us-east-005"),
		S3Bucket:      envOr("S3_PRODUCTS_BUCKET", os.Getenv("S3_BUCKET")),
		S3AccessKey:   os.Getenv("S3_ACCESS_KEY_ID"),
		S3SecretKey:   os.Getenv("S3_SECRET_ACCESS_KEY"),
		S3PublicBase:  strings.TrimRight(os.Getenv("S3_PUBLIC_BASE_URL"), "/"),
		ImportToken:   os.Getenv("IMPORTER_TOKEN"),
		MaxImageBytes: 10 << 20, // 10 MB
	}
	if cfg.DatabaseURL == "" {
		return cfg, errors.New("DATABASE_URL is required")
	}
	if cfg.S3Endpoint == "" || cfg.S3Bucket == "" || cfg.S3AccessKey == "" || cfg.S3SecretKey == "" {
		return cfg, errors.New("S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY are required")
	}
	if !strings.HasPrefix(cfg.S3Endpoint, "http://") && !strings.HasPrefix(cfg.S3Endpoint, "https://") {
		cfg.S3Endpoint = "https://" + cfg.S3Endpoint
	}
	if cfg.S3PublicBase == "" {
		cfg.S3PublicBase = strings.TrimRight(cfg.S3Endpoint, "/") + "/" + cfg.S3Bucket
	}
	return cfg, nil
}

func envOr(k, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		return v
	}
	return fallback
}

func toMySQLDSN(raw string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil {
		return "", fmt.Errorf("parse DATABASE_URL: %w", err)
	}
	if u.Scheme != "mysql" {
		return "", fmt.Errorf("unsupported DATABASE_URL scheme: %s", u.Scheme)
	}
	pw, _ := u.User.Password()
	addr := u.Host
	if u.Port() == "" {
		addr += ":3306"
	}
	c := mysql.Config{
		User:                 u.User.Username(),
		Passwd:               pw,
		Net:                  "tcp",
		Addr:                 addr,
		DBName:               strings.TrimPrefix(u.Path, "/"),
		ParseTime:            true,
		AllowNativePasswords: true,
		Params:               map[string]string{"charset": "utf8mb4"},
	}
	return c.FormatDSN(), nil
}

func slugify(s string, maxLen int) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = reNonSlug.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	if len(s) > maxLen {
		s = strings.Trim(s[:maxLen], "-")
	}
	if s == "" {
		return "item"
	}
	return s
}

func truncate(s string, maxLen int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) > maxLen {
		return string(r[:maxLen])
	}
	return string(r)
}

func cleanDescription(raw string) string {
	s := reHTMLTag.ReplaceAllString(raw, " ")
	s = html.UnescapeString(s)
	s = reSpaces.ReplaceAllString(s, " ")
	return strings.TrimSpace(s)
}

func shortHash(s string) string {
	sum := sha1.Sum([]byte(s))
	return hex.EncodeToString(sum[:])[:8]
}

func (a *app) downloadAndConvertWebP(ctx context.Context, rawURL string) ([]byte, error) {
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return nil, fmt.Errorf("invalid image URL: %s", rawURL)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := a.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("image download HTTP %d", resp.StatusCode)
	}

	data, err := io.ReadAll(io.LimitReader(resp.Body, a.cfg.MaxImageBytes+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > a.cfg.MaxImageBytes {
		return nil, fmt.Errorf("image exceeds %d bytes", a.cfg.MaxImageBytes)
	}

	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("decode image: %w", err)
	}

	var out bytes.Buffer
	if err := nativewebp.Encode(&out, img, nil); err != nil {
		return nil, fmt.Errorf("encode webp: %w", err)
	}
	return out.Bytes(), nil
}

func (a *app) uploadWebP(ctx context.Context, key string, data []byte) (string, error) {
	_, err := a.s3.PutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(a.cfg.S3Bucket),
		Key:         aws.String(key),
		Body:        bytes.NewReader(data),
		ContentType: aws.String("image/webp"),
	})
	if err != nil {
		return "", fmt.Errorf("upload b2: %w", err)
	}
	return a.cfg.S3PublicBase + "/" + key, nil
}

func (a *app) upsertCategory(ctx context.Context, name string) (int64, error) {
	name = truncate(name, 100)
	if name == "" {
		name = "General"
	}
	slug := slugify(name, 100)
	var id int64
	err := a.db.QueryRowContext(ctx, `SELECT id FROM categories WHERE slug = ? LIMIT 1`, slug).Scan(&id)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	res, err := a.db.ExecContext(ctx,
		`INSERT INTO categories (name, slug, icon, color, sort_order) VALUES (?, ?, 'pill', '#e8f5ee', 100)`,
		name, slug,
	)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (a *app) upsertBrand(ctx context.Context, name string) (sql.NullInt64, error) {
	name = truncate(name, 100)
	if name == "" {
		return sql.NullInt64{}, nil
	}
	slug := slugify(name, 100)
	var id int64
	err := a.db.QueryRowContext(ctx, `SELECT id FROM brands WHERE slug = ? LIMIT 1`, slug).Scan(&id)
	if err == nil {
		return sql.NullInt64{Int64: id, Valid: true}, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return sql.NullInt64{}, err
	}
	res, err := a.db.ExecContext(ctx, `INSERT INTO brands (name, slug) VALUES (?, ?)`, name, slug)
	if err != nil {
		return sql.NullInt64{}, err
	}
	newID, err := res.LastInsertId()
	return sql.NullInt64{Int64: newID, Valid: err == nil}, err
}

func firstURL(raw string) string {
	for _, part := range strings.FieldsFunc(raw, func(r rune) bool { return r == ';' || r == '|' }) {
		p := strings.TrimSpace(part)
		if strings.HasPrefix(p, "http://") || strings.HasPrefix(p, "https://") {
			return p
		}
	}
	return ""
}

func parsePrice(s string) (string, error) {
	s = strings.TrimSpace(s)
	s = strings.TrimLeft(s, "₹$,")
	s = strings.ReplaceAll(s, ",", "")
	if s == "" {
		return "0.00", nil
	}
	v, err := strconv.ParseFloat(s, 64)
	if err != nil || v < 0 {
		return "", fmt.Errorf("invalid price %q", s)
	}
	return fmt.Sprintf("%.2f", v), nil
}

func (a *app) handleImport(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "use POST"})
		return
	}
	if a.cfg.ImportToken != "" && r.Header.Get("X-Import-Token") != a.cfg.ImportToken {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	var reader io.Reader
	if strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/form-data") {
		if err := r.ParseMultipartForm(32 << 20); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		f, _, err := r.FormFile("file")
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "missing multipart 'file' field"})
			return
		}
		defer f.Close()
		reader = f
	} else {
		defer r.Body.Close()
		reader = r.Body
	}

	// Strip optional UTF-8 BOM.
	rawBytes, err := io.ReadAll(io.LimitReader(reader, 50<<20))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	rawBytes = bytes.TrimPrefix(rawBytes, []byte{0xEF, 0xBB, 0xBF})

	cr := csv.NewReader(bytes.NewReader(rawBytes))
	cr.LazyQuotes = true
	cr.FieldsPerRecord = -1

	headers, err := cr.Read()
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid CSV header: " + err.Error()})
		return
	}
	col := make(map[string]int, len(headers))
	for i, h := range headers {
		col[strings.ToLower(strings.TrimSpace(h))] = i
	}
	get := func(row []string, key string) string {
		idx, ok := col[key]
		if !ok || idx >= len(row) {
			return ""
		}
		return strings.TrimSpace(row[idx])
	}

	var res importResult
	ctx := r.Context()

	for rowNum := 2; ; rowNum++ {
		row, err := cr.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			res.Failed++
			res.Errors = append(res.Errors, fmt.Sprintf("row %d: %v", rowNum, err))
			continue
		}
		res.Total++

		name := truncate(get(row, "name"), 180)
		if name == "" {
			res.Skipped++
			continue
		}

		mrp, err := parsePrice(get(row, "price"))
		if err != nil {
			res.Failed++
			res.Errors = append(res.Errors, fmt.Sprintf("row %d (%s): %v", rowNum, name, err))
			continue
		}

		categoryID, err := a.upsertCategory(ctx, get(row, "category"))
		if err != nil {
			res.Failed++
			res.Errors = append(res.Errors, fmt.Sprintf("row %d (%s): category: %v", rowNum, name, err))
			continue
		}

		brandID, err := a.upsertBrand(ctx, get(row, "brand"))
		if err != nil {
			res.Failed++
			res.Errors = append(res.Errors, fmt.Sprintf("row %d (%s): brand: %v", rowNum, name, err))
			continue
		}

		slug := slugify(name, 140)
		if srcURL := get(row, "product_url"); srcURL != "" {
			slug = slug + "-" + shortHash(srcURL)
		}

		var imageURL sql.NullString
		if imgSrc := firstURL(get(row, "image_urls")); imgSrc != "" {
			webpBytes, err := a.downloadAndConvertWebP(ctx, imgSrc)
			if err != nil {
				res.Errors = append(res.Errors, fmt.Sprintf("row %d (%s): image skipped: %v", rowNum, name, err))
			} else {
				key := fmt.Sprintf("products/%s.webp", slug)
				uploadedURL, err := a.uploadWebP(ctx, key, webpBytes)
				if err != nil {
					res.Failed++
					res.Errors = append(res.Errors, fmt.Sprintf("row %d (%s): %v", rowNum, name, err))
					continue
				}
				imageURL = sql.NullString{String: truncate(uploadedURL, 255), Valid: true}
			}
		}

		desc := cleanDescription(get(row, "description"))
		packSize := truncate(envOr("", get(row, "pack_size")), 60)
		if packSize == "" {
			packSize = "1 unit"
		}
		avail := strings.ToLower(get(row, "availability"))
		active := avail == "" || strings.Contains(avail, "instock") || avail == "true" || avail == "1"

		_, err = a.db.ExecContext(ctx, `
			INSERT INTO products (slug, name, category_id, brand_id, pack_size, mrp, description, image_url, active, is_demo)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
			ON DUPLICATE KEY UPDATE
				name = VALUES(name),
				category_id = VALUES(category_id),
				brand_id = VALUES(brand_id),
				mrp = VALUES(mrp),
				description = VALUES(description),
				image_url = COALESCE(VALUES(image_url), image_url),
				active = VALUES(active),
				is_demo = 0
		`, slug, name, categoryID, brandID, packSize, mrp, desc, imageURL, active)
		if err != nil {
			res.Failed++
			res.Errors = append(res.Errors, fmt.Sprintf("row %d (%s): db: %v", rowNum, name, err))
			continue
		}
		res.Imported++
	}

	writeJSON(w, http.StatusOK, res)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func main() {
	cfg, err := loadConfig()
	if err != nil {
		log.Fatalf("config error: %v", err)
	}

	dsn, err := toMySQLDSN(cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("dsn error: %v", err)
	}
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		log.Fatalf("db open error: %v", err)
	}
	db.SetMaxOpenConns(10)
	db.SetConnMaxLifetime(5 * time.Minute)
	if err := db.Ping(); err != nil {
		log.Fatalf("db ping error: %v", err)
	}

	s3Client := s3.New(s3.Options{
		Region:       cfg.S3Region,
		BaseEndpoint: aws.String(cfg.S3Endpoint),
		UsePathStyle: true,
		Credentials:  credentials.NewStaticCredentialsProvider(cfg.S3AccessKey, cfg.S3SecretKey, ""),
	})

	a := &app{
		cfg:    cfg,
		db:     db,
		s3:     s3Client,
		client: &http.Client{Timeout: 30 * time.Second},
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "bucket": cfg.S3Bucket})
	})
	mux.HandleFunc("/import", a.handleImport)

	addr := ":" + cfg.Port
	log.Printf("[importer] listening on http://localhost%s (POST /import)", addr)
	log.Fatal(http.ListenAndServe(addr, mux))
}
