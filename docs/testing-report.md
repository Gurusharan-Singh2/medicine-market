# Testing report

Environment: build sandbox (Linux, Node 22, MariaDB 10.11 in MySQL mode, Redis 7). Target runtime is MySQL 8.0 on your Mac via Docker — re-run `npm test` there to confirm.

## Automated — `npm test` (Vitest): 39 passed
Unit (17): payout formula (spec example, minimum, caps, peak in IST, waiting + weekend, distance slabs); money precision & GST; haversine, bounding box, polygon; delivery fee, coupons, totals; password hashing, AES-GCM, TOTP (RFC 6238 vector).

Integration on a fresh `medical_test` database (22): serviceability in/out of area; nearby vendor discovery excludes wholesale & pending; composition search & restricted hiding; **full COD order** (reservation → vendor accept → partner offer → wrong OTPs rejected → pickup/delivery OTPs → stock & batch consumed → earnings ≥ minimum → balanced ledger); vendor rejection reassignment (reservation moves); vendor timeout reassignment; **concurrent partner acceptance (1 winner)**; concurrent vendor acceptance; **stock reservation under 12 concurrent orders never oversells**; restricted product blocked; outside-area order refused; Rx required → `rx_review` → vendor blocked until approval → released; Rx rejection needs reason and cancels; payment webhook success, bad signature rejected, duplicate ignored; payment failure; paid order cancellation refunds once & releases stock; customer cannot cancel after pickup; lab booking + slot capacity; doctor slot double-booking prevented; CMS cannot publish without medical review & support cannot approve; RBAC matrix; vendor cannot act on another vendor's offer.

## End-to-end HTTP journey — `node tests/e2e/run.mjs`: 50 checks passed
Customer OTP login (wrong OTP rejected) → location → search → cart → address → quote → UPI order → sandbox payment/webhook → vendor login, request, accept, preparing/ready, pickup OTP → riders online → offer (no medical data exposed) → accept → ping → wrong pickup OTP rejected → pickup → customer sees delivery OTP (pickup OTP hidden) → delivered → earnings breakdown → invoice; lab booking (home collection); doctor appointment; authorization (customer→admin 403, vendor→delivery 403, anonymous 401, cross-origin CSRF 403); admin 2FA required + TOTP login; payout simulator returns ₹56.00 for 5 km / ₹800 (₹20 + 4×₹7 + 1%); support blocked from payout rules; public pages, sitemap, robots, manifest 200; noindex header on portals.

## Responsive checks (headless Chrome)
Home at 320, 360, 375, 390, 414, 768, 1280 px: no horizontal overflow, no JS errors. PDP, cart, checkout, order tracking, lab test, vendor dashboard (390), rider app (390), admin (1280): no overflow, no JS errors. Map tiles could not load in the sandbox (network policy) — they load on a normal network.

## Production build
`next build` completes (Turbopack) with 4 non-critical file-tracing warnings from the private storage path; builds without database access (all data routes are dynamic).

## Issues found & fixed during testing
- Drizzle `serial` DDL not portable → explicit BIGINT UNSIGNED AUTO_INCREMENT.
- Pool exhaustion under concurrent checkout (queries on the shared pool inside transactions) → moved out of transactions (suite 51 s → 1.2 s).
- Admin action field clash (`action`) for prescription decisions → `decision`.
- E2E: rider offers could belong to older waiting orders → match on order id.
- Login IP rate limit too low for shared NAT → 200/15 min per IP (10 per account).

## Not covered
Real payment/SMS/map providers; real MySQL 8 in CI; browser-driven Playwright suite (screenshots done ad hoc); load testing; accessibility audit with assistive tech.
