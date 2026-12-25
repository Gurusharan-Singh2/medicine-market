# Project status

**State:** local development build — runs end to end with fictional data and mock integrations. Not production-ready (see docs/production-readiness.md).

## Implemented
- Monorepo: `apps/web` (Next.js 16 App Router, React 19, TS strict, Tailwind 4), `apps/realtime` (Socket.IO), `apps/worker` (BullMQ), `packages/database` (Drizzle + MySQL schema, migrations, seed), `packages/core` (business modules), `packages/validation` (Zod).
- Customer: location/serviceability, ETA, search + autocomplete (name, brand, composition), categories, listings with filters/sort/pagination, PDP (Rx/OTC, MRP/price, batch/expiry, same-composition info), wishlist, server cart (guest → user merge), coupons, checkout (address with map pin, prescription, UPI/card/netbanking sandbox, COD), live tracking (map, timeline, delivery OTP), invoices, order history/reorder, recently viewed, notifications, account deletion request.
- Prescriptions: camera/gallery/PDF upload, private storage, pharmacist review (approve / reject / needs clarity) by admin/support or the assigned pharmacy, fulfilment blocked until approved, review history, access audit.
- Vendor portal: registration (retail vs wholesale licence), dashboard KPIs, real-time requests with sound + countdown, accept/reject with reason, preparing/ready, pickup OTP, Rx review, inventory (price/stock/batch/expiry, CSV import, bulk price), low-stock & expiry alerts, settlements/ledger.
- Order engine: single-vendor fulfilment, ranking (distance, price, prep time, rating/acceptance), transactional stock reservation, offer timeouts, rejection/timeout reassignment, auto-cancel + refund when no vendor, FEFO batch draw-down.
- Delivery: partner registration, online/offline with location only while online, requests with earnings estimate + countdown + alert, accept/reject, pickup & delivery OTPs, navigation links, masked customer phone, failed delivery & return-to-vendor, earnings history and breakdowns.
- Payout engine: versioned, scoped (global/city/zone) rules with distance & order-value slabs, min/max, peak hours, weekend/weather/waiting/cancellation/return compensation, rule snapshot at assignment, simulator.
- Labs: tests & packages, lab comparison, home/visit, slots with capacity, booking + payment, phlebotomist assignment, sample collection, report upload (private), lab portal pricing.
- Doctors: directory with specialty/distance filters, SEO city/specialty pages, profiles, slot booking, doctor portal (confirm/complete, schedule), admin verification before publishing.
- CMS: categories, rich text, SEO fields, scheduled publishing, editorial workflow with mandatory medical reviewer.
- Admin: dashboard & business report (GOV, net revenue, commissions, delivery expense, cancellation rate, avg delivery time, contribution margin/order), orders (cancel/refund/reassign/find rider), Rx queue, vendor/partner/lab/doctor verification, catalogue (reviewed/restricted/active), live fleet map, payout rules + simulator, zones/radius & settings, finance (double-entry ledger, settlements, refunds), coupons & banners, CMS, support tickets, users & roles, audit log.
- Platform: RBAC + permissions enforced server-side, OTP & password login, admin TOTP 2FA, httpOnly session cookies (+ Bearer tokens for mobile), CSRF origin check, rate limiting, Zod validation, AES-GCM encryption of bank/UPI data, upload magic-byte validation, notifications (in-app + queued SMS/email/push mocks), PWA (manifest, service worker that never caches private data, offline page), SEO (metadata, canonical, sitemap, robots, Product/Breadcrumb/Article/Physician JSON-LD, noindex on private areas).

## Key decisions
| Decision | Why |
|---|---|
| **MySQL 8 instead of PostgreSQL/PostGIS** | Requested by the user (existing mysql80 + phpMyAdmin). Spatial queries use `ST_Distance_Sphere` with B-tree bounding-box pre-filtering on lat/lng; zone polygons evaluated in code. |
| **Drizzle ORM instead of Prisma** | Prisma's engine binaries could not be downloaded in the build environment, so it couldn't be tested. Drizzle is pure TypeScript, emits plain SQL migrations (`packages/database/migrations`) and works identically in Docker. |
| Shadcn-style components hand-written | Same patterns (Tailwind + variants) without the CLI/registry download; tokens in `globals.css`. |
| Reuse existing mysql80 via `host.docker.internal:3307` | Visible in the existing phpMyAdmin; separate `medical` database so other projects are untouched. |
| Single-vendor orders | Per spec for v1; schema keeps `vendor_assignments` per order for future split orders. |
| Prices are GST-inclusive | Indian MRP convention; GST is shown as "included" on totals and invoices. |
| Realtime best-effort + polling fallback | Pages keep working if Redis/realtime is down. |

## Known limitations
- Road distance/ETA use a mock (straight line × 1.3 at 20 km/h) unless OSRM/Google is configured.
- Payments are sandbox only; Razorpay order creation + webhook verification are implemented but untested without keys.
- Web push uses the service worker hooks only (no VAPID subscription flow yet); SMS/email/WhatsApp are mock providers.
- Browser geolocation pauses in the background — native apps needed for reliable background tracking.
- Map tiles from OpenStreetMap (dev usage policy); use a commercial tile provider in production.
- Admin settings are edited as JSON; no per-field forms yet. Permissions are defined in code (mirrored to DB tables) rather than editable roles.
- No multi-vendor split orders, no video consultation, no automated KYC/document OCR.
- Legal documents are placeholders marked as drafts.
- Built and tested against MariaDB 10.11 (MySQL-compatible) in the build sandbox; target runtime is your MySQL 8.0.
