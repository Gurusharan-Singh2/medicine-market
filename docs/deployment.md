# Deployment guide

1. **Database**: managed MySQL 8 (utf8mb4), automated backups, PITR. Create DB + least-privilege user. Run `npm run db:migrate` in the release pipeline (never `db:reset`/seed in production).
2. **Secrets**: `APP_ENCRYPTION_KEY` (32+ random chars, rotate via re-encryption), `REALTIME_SECRET`, `PAYMENT_WEBHOOK_SECRET`/Razorpay keys, `DATABASE_URL`, `REDIS_URL`. Set `NODE_ENV=production`, `COOKIE_SECURE=true`, `OTP_DEV_ECHO=false`, `ALLOWED_ORIGINS`, `REALTIME_CORS_ORIGINS`, `NEXT_PUBLIC_SITE_URL`.
3. **Build** the image (`infrastructure/Dockerfile`) once; run it as `web` (`npm run start -w @medical/web`), `realtime` and `worker` with different commands. Scale web horizontally; realtime needs sticky sessions or the Socket.IO Redis adapter when > 1 instance.
4. **Storage**: S3-compatible private bucket for prescriptions, lab reports, KYC.
5. **Edge**: HTTPS (HSTS), WAF, rate limiting at the load balancer, CDN for `/_next/static` and `/icons`.
6. **Admins**: enroll TOTP for every admin (production refuses admin login without it); remove demo users.
7. **Observability**: structured logs, error tracking, uptime checks on `/` and realtime `/health`, queue dashboards.
8. **Data retention** jobs run in the worker (`settings.retention`); review periods with legal counsel.
