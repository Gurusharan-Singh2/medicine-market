# External service integration checklist

All integrations fall back to mocks when credentials are missing, so the app runs locally without keys.

| Service | Current | To go live |
|---|---|---|
| Payments | `mock` sandbox gateway (`/pay/{id}` page → signed webhook) | Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`; add Razorpay Checkout JS on `/pay/[id]`; register webhook `https://<domain>/api/v1/payments/webhook` (events `payment.captured`, `payment.failed`); implement refund API call in `payments.refundOrder`. Never handle raw card data. |
| SMS / OTP | console mock in worker | MSG91 (`MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`) adapter included; register DLT sender ID & templates (TRAI). Set `OTP_DEV_ECHO=false`. |
| Email | console mock | Set `SMTP_HOST` and plug nodemailer/SES/Postmark into `apps/worker/src/providers.ts`. |
| WhatsApp | mock adapter | Use a BSP (Gupshup, Twilio, Meta Cloud API) with approved templates. |
| Web push | SW `push` handler ready | Generate VAPID keys, store subscriptions, send via `web-push` in the worker. Native: FCM/APNs through Capacitor. |
| Geocoding | OSM Nominatim (dev, rate-limited) + zone list | Google Places / Mapbox; set `GEOCODER`. |
| Road distance / ETA | mock (×1.3 detour, 20 km/h) | `MAP_PROVIDER=osrm` + `OSRM_URL`, or add a Google Distance Matrix provider in `core/src/geo.ts`. |
| Map tiles | OpenStreetMap public tiles | Commercial tiles (Mapbox, MapTiler, Google) — OSM public tiles are not for production traffic. |
| File storage | local private volume (`STORAGE_DIR`) | S3/MinIO with private buckets + server-side encryption; swap `core/src/storage.ts`. |
| Redis | docker `redis:7` | Managed Redis with TLS/auth. |
