# REST API v1

Base: `/api/v1`. JSON in/out. Errors: `{ "error": { "code", "message", "details?" } }` with HTTP 400/401/403/404/409/422/429/500.
Auth: httpOnly cookie `mh_session` (web) or `Authorization: Bearer <token>` (mobile — send `X-Client: native` on OTP verify to receive the token). Mutating cookie requests must come from an allowed Origin (CSRF protection).

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | /auth/otp/request | public | `{target}` phone/email → sends OTP (dev: `devCode`) |
| POST | /auth/otp/verify | public | `{target, code}` → session; merges guest cart |
| POST | /auth/login | public | staff/partners `{email (or mobile), password, totp?, portal?}` → `{needsTotp}` or session. `portal` (admin, vendor, delivery, lab, doctor) refuses accounts of other portals. Each portal has its own cookie (`mh_admin`, `mh_vendor` …; shop: `mh_session`) |
| POST | /auth/logout · GET /auth/me | any | portal from the `x-portal` header; default: shop |
| GET/POST | /location | public | serviceability `?lat&lng` / save location cookie |
| GET | /location/search?q= | public | address autocomplete |
| GET | /products?q&category&brand&rx&sort&page&ids | public | listing with local availability & price |
| GET | /products/{slug} · /categories · /search/autocomplete?q= | public | |
| GET/PUT | /cart | public | server cart (guest cookie or user) `{productId, qty}` |
| POST | /checkout/quote | public | `{items, couponCode?, tip?, addressId?}` → totals, ETA, COD eligibility |
| POST | /orders/:code/spin | customer | spins the wheel of the order: `{gifts, index, won}`; a second call returns the same gift (GET /orders/:code has `spin`) |
| GET/POST | /orders | customer | list / place from cart `{addressId, paymentMethod, couponCode?, prescriptionId?, tip?}` → `{code, payUrl?}` |
| GET | /orders/{code} · /orders/{code}/invoice | owner, staff | tracking (partner location, timeline, delivery OTP for owner) / printable invoice |
| POST | /orders/{code}/cancel | owner | before pickup |
| POST | /payments/webhook | provider | HMAC-SHA256 signature (`X-Razorpay-Signature`/`X-Webhook-Signature`), idempotent |
| POST | /payments/mock/complete | owner | sandbox gateway outcome |
| GET/POST | /prescriptions | customer | list / multipart upload (`file`, patientName, doctorName, note, assist) |
| GET | /files/{prescription\|lab-report}/{id} | owner / authorised reviewer | private file stream, audited |
| GET/POST/DELETE | /addresses | customer | |
| GET/POST | /wishlist · /notifications | customer | |
| GET | /realtime/token | any | signed Socket.IO room token |
| POST | /support · /account/delete | customer | |
| GET | /labs/tests/{slug} · /labs/slots?labId&date | public | labs offering a test / slot availability |
| POST | /labs/bookings | customer | book (home/visit), returns payUrl for online |
| GET | /doctors/slots?doctorId&date | public | |
| POST | /doctors/appointments | customer | |
| POST | /vendor/register · /delivery/register | public | partner applications (pending KYC) |
| GET | /vendor/dashboard | vendor | KPIs, offers, active orders, alerts |
| POST | /vendor/offers/{id} | vendor | `{accept, reason?}` |
| POST | /vendor/orders/{id}/status | vendor | `{status: preparing\|ready_for_pickup}` |
| POST | /vendor/prescriptions/{id} | vendor pharmacist | `{action, reason?}` for orders assigned to them |
| GET/PUT | /vendor/inventory · POST /vendor/inventory/import · /bulk-price · /vendor/documents | vendor | |
| GET | /delivery/state | partner | profile, offer, active job (privacy-filtered), earnings |
| POST | /delivery/online · /delivery/ping | partner | availability; location (ignored when offline) |
| POST | /delivery/offers/{id} | partner | `{accept}` |
| POST | /delivery/orders/{id} | partner | `{action: going_to_pickup\|arrived_at_pharmacy\|pickup\|arrived_at_customer\|deliver\|fail\|return_to_vendor, otp?, reason?}` |
| POST | /lab/bookings/{id} · /lab/bookings/{id}/report · PUT /lab/prices | lab | |
| POST | /doctor/appointments/{id} · PUT /doctor/profile | doctor | |
| GET | /admin/fleet | admin/support | online partners & jobs |
| POST | /admin/catalogue/import | admin | adds items from a CSV: `{sectionId (default 1, medicine), categoryId?, addStock, defaultStock, vendorId?, rows}` |
| GET/POST | /admin/catalogue/details | admin | `?section=` all items as CSV with what is missing; POST `{rows}` corrects them by id (empty cell = no change) |
| POST | /admin/vendors/import | admin | adds stores from a CSV: `{sectionId, rows}`; the new passwords are in the answer once |
| POST | /admin/actions | admin/support | `{action, ...}` — see below |

`/admin/actions` actions (each permission-checked and audit-logged): `vendor.kyc`, `vendor.section {vendorId, sectionId}`, `vendor.commission`, `partner.kyc`, `lab.kyc`, `doctor.verify`, `rx.review {prescriptionId, decision, reason}`, `order.cancel`, `order.refund {orderId, amount?, reason}` (adds a pending refund), `refund.sent {refundId, reason: UTR}`, `order.reassign_vendor`, `order.search_partner`, `product.update`, `category.commission`, `payout.create`, `payout.simulate`, `setting.update`, `zone.save`, `city.update`, `pincode.save {rows}`, `pincode.update {pincodes, active?, zoneId?}`, `pincode.delete`, `settle`, `coupon.upsert`, `spin.save`, `banner.upsert`, `post.save`, `post.transition`, `ticket.update`, `user.status`.

Realtime events (Socket.IO, rooms from the token): `order_updated`, `partner_location`, `vendor_offer`, `delivery_request`, `notification`, `rx_pending`.
