# Nearwell — hyperlocal medicines, lab tests & doctors (local build)

> **Nearwell** is a configurable temporary brand (`NEXT_PUBLIC_BRAND_NAME`). All businesses, people and medical content are **fictional demo data**. Payments, SMS, email and maps use **mock/sandbox adapters** — nothing here is a live production integration.

## Quick start (Docker — recommended)

Requires your existing `localrun` stack running (MySQL 8 `mysql80` on port **3307**, phpMyAdmin on **8081**).

```bash
cd localrun/medical
cp .env.example .env            # already present; edit secrets if you like
docker compose up -d --build    # first build ~3–5 min
docker compose logs -f migrate  # creates DB `medical`, migrates, seeds (~1 min)
```

| What | URL |
|---|---|
| Customer site / PWA | http://localhost:3100 |
| Pharmacy portal | http://localhost:3100/vendor |
| Delivery partner app | http://localhost:3100/delivery-partner |
| Lab partner portal | http://localhost:3100/lab-partner |
| Doctor portal | http://localhost:3100/doctor |
| Admin / operations | http://localhost:3100/admin |
| Realtime (Socket.IO) health | http://localhost:3101/health |
| Database (phpMyAdmin) | http://localhost:8081 → database **`medical`** |

## Test credentials

| Role | Login | Password / code |
|---|---|---|
| Customer | mobile `9000000001` … `9000000005` (or any new number) | OTP is shown on screen (mock SMS) |
| Super admin | `admin@medical.local` | `Admin@123` + 2FA code: `docker compose exec web npm run admin:totp` (or add secret `JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP` to an authenticator app) |
| Support / operations | `support@medical.local` | `Support@123` |
| Pharmacy (vendor) | `vendor1@medical.local` … `vendor10@medical.local` | `Vendor@123` (vendor 9 = wholesale only, vendor 10 = pending KYC) |
| Delivery partner | `rider1@medical.local` … `rider20@medical.local` | `Rider@123` (riders 18–20 pending approval) |
| Laboratory | `lab1@medical.local` … `lab5@medical.local` | `Lab@123` |
| Doctor | `doctor1@medical.local` … `doctor3@medical.local` | `Doctor@123` |

Coupons: `WELCOME50`, `HEALTH10`. Demo city: Lucknow (Hazratganj, Gomti Nagar, Aliganj, Indira Nagar, Alambagh, Aminabad).

## Try the full order flow (3 browser windows)
1. **Rider** (`rider1`): open `/delivery-partner`, tap **Go online** and allow location (riders only receive requests while online and recently located).
2. **Customer**: set location (e.g. *Hazratganj*), add 2 OTC items (≥ ₹99), checkout → UPI → *Simulate successful payment*.
3. **Pharmacy** (`vendor1`/`vendor2`): new request appears with sound + countdown → **Accept** → **Ready for pickup** (shows pickup OTP).
4. **Rider**: accept request → enter pickup OTP → enter customer's delivery OTP (shown on the customer's order page) → earnings appear with breakdown.
5. **Admin**: dashboard, live fleet, ledger/settlements, payout simulator.

Prescription medicines: upload a prescription at checkout; the order waits in **rx_review** until a pharmacist approves it (Admin → Prescriptions, or the assigned pharmacy's pharmacist).

## Commands

| Task | Command |
|---|---|
| Install dependencies | `npm install` |
| Start infrastructure (Redis) | `docker compose up -d redis` |
| Migrations | `npm run db:migrate` |
| Seed demo data | `npm run db:seed` (skips if data exists) |
| Apply data patches (idempotent, e.g. Sexual Wellness category) | `npm run db:patch` |
| Fresh demo DB | `npm run db:reset` (drops/recreates **only** `medical`) |
| Dev server | `npm run dev` · `npm run dev:realtime` · `npm run dev:worker` |
| Tests (unit + integration on `medical_test`) | `npm test` |
| End-to-end API journey | `node tests/e2e/run.mjs` (app running) |
| Production build | `npm run build` then `npm start` |
| Generate a migration after schema changes | `npm run db:generate` |

Running without Docker: `scripts/local-setup.sh` (uses `mysql://root:root@127.0.0.1:3307/medical`).

## Documentation
- [PROJECT_STATUS.md](PROJECT_STATUS.md) · [TASKS.md](TASKS.md)
- [docs/architecture.md](docs/architecture.md) — modules, data model, key decisions
- [docs/api.md](docs/api.md) — REST API v1
- [docs/integrations.md](docs/integrations.md) — payments, maps, SMS, email, push, storage
- [docs/deployment.md](docs/deployment.md) — production deployment guide
- [docs/mobile-apps.md](docs/mobile-apps.md) — Capacitor Android/iOS conversion
- [docs/testing-report.md](docs/testing-report.md)
- [docs/production-readiness.md](docs/production-readiness.md) — checklist + regulatory/operational requirements
