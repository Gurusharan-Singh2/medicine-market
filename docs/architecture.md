# Architecture

```
localrun/medical
├── apps/web          Next.js 16 (App Router) — customer site, all portals, REST API v1 (/api/v1/*)
├── apps/realtime     Socket.IO server — subscribes to Redis channel "rt", fans out to rooms
├── apps/worker       BullMQ worker — notifications, offer timeouts, sweeps, data retention
├── packages/database Drizzle schema (MySQL 8), SQL migrations, seed, reset
├── packages/core     Business modules (framework-agnostic, reused by web/worker/realtime)
├── packages/validation Zod request schemas shared by API and forms
├── infrastructure/   Dockerfile
├── tests/            unit, integration (medical_test DB), e2e (HTTP journey)
└── docs/
```

`packages/core` modules: `auth`, `rbac`, `serviceability` (location engine), `catalogue`, `cart`, `fees` (customer charges), `orders` (assignment, reservation, delivery workflow), `payout` (partner earnings engine), `payments`, `ledger`, `finance`, `labs`, `doctors`, `cms`, `notifications`, `storage`, `crypto`, `settings`, `redis`, `queues`, `audit`.

Web, realtime and worker can scale independently: the web tier is stateless (sessions in MySQL, cache/rate limits in Redis), realtime is stateless behind Redis pub/sub, workers scale by BullMQ concurrency.

## Request flow
UI (server components for SEO pages, client components for interactive flows) → `/api/v1` route handlers wrapped by `route()` (auth, RBAC, CSRF origin check, Zod) → `@medical/core` → MySQL. Events → `publish()` to Redis → realtime → browser. Slow work → BullMQ.

## Location & serviceability
1. Resolve city (nearest active city within 30 km) and zone (polygon if defined, else circle).
2. Effective radius = min(global `service.maxRadiusKm` = 6, city max, zone max, vendor radius).
3. Bounding box on indexed `(lat,lng)` → exact `ST_Distance_Sphere` → shortlist vendors.
4. Road distance via provider (mock / OSRM; Google adaptable) for final eligibility, delivery fee and payout.
5. Orders outside serviceable area are refused at quote and placement.

## Order assignment
`placeOrder`: validate address → restricted/Rx checks → quote → rank vendors that can fulfil the whole cart (licensed retail, approved, open, stock with unexpired batch) by weighted score → **transactional reservation** (`UPDATE … SET reserved = reserved + q WHERE stock − reserved ≥ q`) → order + items. Online payment → `pending_payment` until a verified webhook. Rx orders → `rx_review` until a pharmacist approves. Then a vendor offer with timeout (BullMQ delayed job + API sweeps). Reject/timeout → release reservation → next vendor; none left → cancel + refund. Accept → partner search (nearest online, recently seen, not busy) with its own offer timeout. Acceptance uses `SELECT … FOR UPDATE` + conditional updates, so concurrent accepts can't double-assign.

## Money
- DECIMAL(12,2) in DB, integer paise in code (`money.ts`).
- Customer charges (`fees.ts`) and partner earnings (`payout.ts`) are separate calculations.
- Double-entry ledger (`ledger_entries` + unique `ledger_transactions.txn_id`) — every posting is balanced and idempotent; refunds, settlements, webhooks are idempotent via unique keys.

## Security & privacy
RBAC map in `rbac.ts` (mirrored to `permissions`/`role_permissions`); server-side checks on every route; vendor/partner/lab data scoped by owning user; prescriptions & lab reports in private storage served only via `/api/v1/files/*` with authorisation + audit; partners never receive medicines/prescriptions; bank/UPI encrypted (AES-256-GCM); sessions are random tokens stored hashed; staff need password (+TOTP for admins); rate limits on OTP/login/uploads; CSP-safe headers; X-Robots-Tag noindex on private areas.

## Data model (61 tables)
Identity: users, sessions, otp_codes, permissions, role_permissions, customer_profiles · Geography: cities, zones, addresses · Vendors: vendors, vendor_licences, vendor_documents · Catalogue: categories, brands, manufacturers, compositions, products, vendor_inventory, inventory_batches, inventory_adjustments · Rx: prescriptions, prescription_reviews · Commerce: carts, cart_items, wishlist, coupons, orders, order_items, order_status_history, vendor_assignments · Delivery: delivery_partners, delivery_partner_documents, delivery_partner_locations, delivery_assignments, payout_rules, delivery_earnings · Money: payments, payment_webhook_events, refunds, ledger_entries, ledger_transactions, settlements, commission_rules · Labs: laboratories, lab_tests (tests + packages), lab_test_prices, lab_bookings, sample_collections, lab_reports · Doctors: specializations, doctors, doctor_appointments · CMS: blog_categories, blog_posts, banners · Ops: notifications, support_tickets, audit_logs, settings, legal_documents.

Schema: `packages/database/src/schema.ts`; SQL: `packages/database/migrations/`.
