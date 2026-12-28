/**
 * End-to-end API journey against a running app (default http://localhost:3100):
 * customer OTP login → location → cart → address → UPI order → sandbox payment → vendor accepts →
 * rider goes online, accepts, picks up (pickup OTP) and delivers (customer OTP) → invoice;
 * plus lab booking, doctor appointment, admin 2FA login, payout simulation and authorization checks.
 * Usage: node tests/e2e/run.mjs   (BASE_URL=... to override)
 */
import { createHmac } from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) failures++;
};

class Client {
  jar = new Map();
  async req(path, { method, body, form } = {}) {
    const headers = { Origin: BASE, Cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ") };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(BASE + path, { method: method ?? (body !== undefined || form ? "POST" : "GET"), headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined), redirect: "manual" });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [kv] = c.split(";");
      const [k, ...v] = kv.split("=");
      if (/expires=Thu, 01 Jan 1970/i.test(c) || v.join("=") === "") this.jar.delete(k);
      else this.jar.set(k, v.join("="));
    }
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { raw: text }; }
    return { status: res.status, json };
  }
}

function totp(secret) {
  const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, val = 0; const out = [];
  for (const ch of secret) { val = (val << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", Buffer.from(out)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}

async function main() {
  // ---------- customer ----------
  const cust = new Client();
  const phone = `97${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  const otp = await cust.req("/api/v1/auth/otp/request", { body: { target: phone } });
  ok(otp.status === 200 && otp.json.devCode, "customer requests OTP (mock SMS, dev code echoed)");
  const bad = await cust.req("/api/v1/auth/otp/verify", { body: { target: phone, code: otp.json.devCode === "000000" ? "111111" : "000000" } });
  ok(bad.status === 400, "wrong OTP rejected");
  const login = await cust.req("/api/v1/auth/otp/verify", { body: { target: phone, code: otp.json.devCode } });
  ok(login.status === 200 && login.json.user.role === "customer", "customer logged in with OTP (new account created)");
  const loc = await cust.req("/api/v1/location", { body: { lat: 26.852, lng: 80.947, label: "Hazratganj" } });
  ok(loc.json.serviceable === true, `location serviceable, ETA ${loc.json.etaMins} min`);
  const search = await cust.req("/api/v1/products?q=Vitamin&pageSize=10");
  const picks = search.json.items.filter((p) => p.available && !p.rxRequired).slice(0, 2);
  ok(picks.length === 2, "medicine search returns available OTC products");
  for (const p of picks) await cust.req("/api/v1/cart", { method: "PUT", body: { productId: p.id, qty: 1 } });
  const cart = await cust.req("/api/v1/cart");
  ok(cart.json.items.length === 2, "items added to server cart");
  const badAddr = await cust.req("/api/v1/addresses", { body: { label: "Home", recipientName: "E2E Customer", phone, line1: "1 Chowk Rd", city: "Lucknow", pincode: "226003", lat: 26.8686, lng: 80.9107 } });
  ok(badAddr.status === 422, "address in an unserviceable PIN code is refused");
  const offLoc = await cust.req("/api/v1/location", { body: { lat: 26.8686, lng: 80.9107, label: "Chowk", pincode: "226003" } });
  ok(offLoc.status === 200 && offLoc.json.saved === false && offLoc.json.code === "pincode", "unserviceable location is not saved");
  const addr = await cust.req("/api/v1/addresses", { body: { label: "Home", recipientName: "E2E Customer", phone, line1: "1 Test Marg", city: "Lucknow", pincode: "226001", lat: 26.852, lng: 80.947, isDefault: true } });
  ok(addr.status === 200 && addr.json.serviceability.serviceable, "address saved and serviceable");
  const quote = await cust.req("/api/v1/checkout/quote", { body: { items: cart.json.items, addressId: addr.json.id } });
  ok(quote.json.totals && Number(quote.json.totals.total) > 0, `quote total ₹${quote.json.totals?.total}`);
  const dq = await cust.req("/api/v1/checkout/quote", { body: { items: cart.json.items, addressId: addr.json.id, donate: true } });
  ok(dq.json.donationOffer && Number(dq.json.totals.donation) > 0 && Number(dq.json.totals.total) === Number(quote.json.totals.total) + Number(dq.json.totals.donation), `donation ₹${dq.json.totals?.donation} added to the total`);
  const one = await cust.req("/api/v1/checkout/quote", { body: { items: [{ productId: picks[0].id, qty: 1 }], addressId: addr.json.id } });
  const below = Number(one.json.totals.itemsTotal) < 99;
  ok(one.json.serviceable && (below ? Number(one.json.totals.smallCartFee) > 0 : Number(one.json.totals.smallCartFee) === 0), `small cart: items ₹${one.json.totals.itemsTotal} → charge ₹${one.json.totals.smallCartFee} (order still allowed)`);
  const placed = await cust.req("/api/v1/orders", { body: { addressId: addr.json.id, paymentMethod: "upi", donate: true } });
  ok(placed.status === 200 && placed.json.payUrl, `order ${placed.json.code} placed, redirect to sandbox payment`);
  const providerOrderId = placed.json.payUrl.split("/pay/")[1];
  const pay = await cust.req("/api/v1/payments/mock/complete", { body: { providerOrderId, outcome: "success" } });
  ok(pay.status === 200, "sandbox payment success (signed webhook processed)");
  let ord = await cust.req(`/api/v1/orders/${placed.json.code}`);
  ok(ord.json.order.status === "awaiting_vendor" && ord.json.order.paymentStatus === "paid", "paid order sent to pharmacy");

  // ---------- vendor ----------
  const vendor = new Client();
  const vendorId = ord.json.order.vendorId;
  const vl = await vendor.req("/api/v1/auth/login", { body: { email: `vendor${vendorId}@medical.local`, password: "Vendor@123" } });
  ok(vl.status === 200 && vl.json.redirect === "/vendor", "vendor logged in");
  let dash = await vendor.req("/api/v1/vendor/dashboard");
  const offer = dash.json.offers.find((o) => o.code === placed.json.code);
  ok(!!offer, "vendor sees real-time order request with countdown");
  // riders near the pharmacy open the app and go online (location shared only while online)
  const riders = [];
  for (let i = 1; i <= 10; i++) {
    const r = new Client();
    await r.req("/api/v1/auth/login", { body: { email: `rider${i}@medical.local`, password: "Rider@123" } });
    const on = await r.req("/api/v1/delivery/online", { body: { online: true, lat: ord.json.vendor.lat + i * 0.002, lng: ord.json.vendor.lng } });
    if (on.status === 200) riders.push(r);
  }
  ok(riders.length > 0, `${riders.length} riders online near the pharmacy`);
  const acc = await vendor.req(`/api/v1/vendor/offers/${offer.id}`, { body: { accept: true } });
  ok(acc.status === 200, "vendor accepted order");
  await vendor.req(`/api/v1/vendor/orders/${offer.orderId}/status`, { body: { status: "preparing" } });
  await vendor.req(`/api/v1/vendor/orders/${offer.orderId}/status`, { body: { status: "ready_for_pickup" } });
  dash = await vendor.req("/api/v1/vendor/dashboard");
  const active = dash.json.active.find((o) => o.code === placed.json.code);
  ok(!!active?.pickupOtp, "vendor marked ready; pickup OTP shown to pharmacy");

  // ---------- delivery partner ----------
  // find the rider who received the offer by checking a few riders' state
  let rider, state;
  for (const r of riders) {
    const st = (await r.req("/api/v1/delivery/state")).json;
    if (st.offer?.orderId === offer.orderId) { rider = r; state = st; break; }
  }
  ok(!!state?.offer, `rider received delivery request (₹${state?.offer?.earningsEstimate} est., ${state?.offer?.totalKm} km)`);
  ok(state?.offer && !("items" in state.offer) && !JSON.stringify(state.offer).includes("prescription"), "delivery request exposes no medicines or prescription data");
  const ra = await rider.req(`/api/v1/delivery/offers/${state.offer.id}`, { body: { accept: true } });
  ok(ra.status === 200, "rider accepted");
  const job = (await rider.req("/api/v1/delivery/state")).json;
  const seenByCustomer = (await cust.req(`/api/v1/orders/${placed.json.code}`)).json;
  ok(/\d{10}$/.test(job.active?.drop.phone ?? "") && /\d{10}$/.test(seenByCustomer.partner?.phone ?? ""), "rider and customer can call each other");
  ok(!/"phone"/.test(JSON.stringify(state.offer)), "no phone number in a request that is not accepted yet");
  const others = riders.filter((r) => r !== rider);
  const theirs = await Promise.all(others.map(async (r) => (await r.req("/api/v1/delivery/state")).json));
  ok(theirs.filter((s) => s.missed && s.offer?.orderId !== offer.orderId).length >= 1, "the other riders see that it is already picked");
  await rider.req("/api/v1/delivery/ping", { body: { lat: 26.851, lng: 80.946 } });
  const oid = state.offer.orderId;
  await rider.req(`/api/v1/delivery/orders/${oid}`, { body: { action: "going_to_pickup" } });
  await rider.req(`/api/v1/delivery/orders/${oid}`, { body: { action: "arrived_at_pharmacy" } });
  const wrong = await rider.req(`/api/v1/delivery/orders/${oid}`, { body: { action: "pickup", otp: active.pickupOtp === "0000" ? "1111" : "0000" } });
  ok(wrong.status === 400, "wrong pickup OTP rejected");
  const pu = await rider.req(`/api/v1/delivery/orders/${oid}`, { body: { action: "pickup", otp: active.pickupOtp } });
  ok(pu.status === 200, `pickup verified with OTP ${pu.status !== 200 ? JSON.stringify(pu.json) : ""}`);
  ord = await cust.req(`/api/v1/orders/${placed.json.code}`);
  ok(ord.json.order.status === "out_for_delivery" && ord.json.order.deliveryOtp, "customer sees out-for-delivery and their delivery OTP");
  ok(ord.json.order.pickupOtp === undefined, "pickup OTP is hidden from the customer");
  const dl = await rider.req(`/api/v1/delivery/orders/${oid}`, { body: { action: "deliver", otp: ord.json.order.deliveryOtp } });
  ok(dl.status === 200, "delivered with customer OTP");
  state = (await rider.req("/api/v1/delivery/state")).json;
  const later = (await cust.req(`/api/v1/orders/${placed.json.code}`)).json;
  ok(later.partner && later.partner.phone === null && !state.active, "both numbers are gone after delivery");
  const earn = state.history.find((h) => h.orderId === oid);
  ok(earn && Number(earn.amount) >= 25, `rider earnings recorded ₹${earn?.amount} with breakdown (${earn?.breakdown?.lines?.length} lines)`);
  const inv = await cust.req(`/api/v1/orders/${placed.json.code}/invoice`);
  ok(inv.status === 200 && String(inv.json.raw).includes("Tax Invoice"), "invoice available after delivery");
  ok(Number(ord.json.order.donation) === Number(dq.json.totals.donation) && String(inv.json.raw).includes("Donation"), "donation stored on the order and shown on the invoice");
  const ro = await cust.req(`/api/v1/orders/${placed.json.code}/reorder`, { method: "POST" });
  ok(ro.status === 200 && ro.json.added >= 1, `reorder added ${ro.json.added} item(s) back to cart`);
  const pr = await cust.req("/api/v1/account/profile", { method: "PUT", body: { name: "E2E Customer" } });
  ok(pr.status === 200, "profile name updated");

  // ---------- labs & doctors ----------
  const t = await cust.req("/api/v1/labs/tests/lipid-profile");
  const lab = t.json.labs[0];
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + 2 * 86400000));
  const slots = await cust.req(`/api/v1/labs/slots?labId=${lab.id}&date=${date}`);
  const slot = slots.json.slots.find((s) => s.available);
  const lb = await cust.req("/api/v1/labs/bookings", { body: { labId: lab.id, testId: t.json.test.id, patientName: "E2E", patientAge: 34, patientGender: "female", mode: "home", slotDate: date, slotTime: slot.time, addressId: addr.json.id, paymentMethod: "cod" } });
  ok(lb.status === 200 && lb.json.code, `lab test booked with home collection (${lb.json.code})`);
  const appt = await cust.req("/api/v1/doctors/slots?doctorId=1&date=" + date);
  const as = appt.json.slots.find((s) => s.available);
  if (as) {
    const ap = await cust.req("/api/v1/doctors/appointments", { body: { doctorId: 1, date, time: as.time, patientName: "E2E", patientPhone: phone } });
    ok(ap.status === 200, "doctor appointment requested");
  } else ok(true, "doctor has no slots that day (skipped)");

  // ---------- admin & authorization ----------
  const forb = await cust.req("/api/v1/admin/actions", { body: { action: "payout.simulate", pickupKm: 1, dropKm: 1, orderValue: 100 } });
  ok(forb.status === 401, "customer cannot call admin APIs (401)");
  const vforb = await vendor.req("/api/v1/delivery/state");
  ok(vforb.status === 401, "vendor cannot access delivery partner APIs (401)");
  const anon = await new Client().req("/api/v1/vendor/dashboard");
  ok(anon.status === 401, "anonymous request rejected (401)");
  const csrf = await fetch(BASE + "/api/v1/cart", { method: "PUT", headers: { "Content-Type": "application/json", Origin: "https://evil.example" }, body: JSON.stringify({ productId: 1, qty: 1 }) });
  ok(csrf.status === 403, "cross-origin mutation blocked (CSRF)");
  const admin = new Client();
  const a1 = await admin.req("/api/v1/auth/login", { body: { email: "admin@medical.local", password: "Admin@123" } });
  ok(a1.json.needsTotp === true, "admin login requires 2FA");
  const a2 = await admin.req("/api/v1/auth/login", { body: { email: "admin@medical.local", password: "Admin@123", totp: totp(process.env.ADMIN_TOTP_SECRET ?? "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP") } });
  ok(a2.status === 200 && a2.json.redirect === "/admin", "admin logged in with TOTP");
  const sim = await admin.req("/api/v1/admin/actions", { body: { action: "payout.simulate", ruleId: 1, pickupKm: 1.5, dropKm: 3.5, orderValue: 800, at: "2026-12-23T08:30:00Z" } });
  ok(sim.status === 200 && sim.json.earnings === "56.00", `payout simulator: ₹20 + 4km×₹7 + 1%×₹800 = ₹${sim.json.earnings}`);

  // ---------- uploads by section ----------
  const tag = Date.now().toString(36);
  const item = (over) => ({ name: `Test Basmati Rice ${tag}`, category: "Test Staples", price: "120", ...over });
  const grocery = await admin.req("/api/v1/admin/catalogue/import", { body: { sectionId: 2, addStock: true, defaultStock: 5, rows: [item()] } });
  ok(grocery.status === 200 && grocery.json.imported === 1, "admin uploads an item to Grocery");
  const seen = await cust.req(`/api/v1/products?q=${encodeURIComponent(`Test Basmati Rice ${tag}`)}`);
  ok(!seen.json.items.some((p) => p.name.includes(tag)), "the grocery item is not in the shop");
  // ---------- edit one product ----------
  const med = { name: `Test Edit Syrup ${tag}`, category: "Fever", price: "120" };
  await admin.req("/api/v1/admin/catalogue/import", { body: { addStock: true, defaultStock: 5, rows: [med] } });
  const find = async (q) => (await cust.req(`/api/v1/products?q=${encodeURIComponent(q)}`)).json.items.find((p) => p.name.includes(tag));
  const url = `/api/v1/admin/catalogue/products/${(await find(med.name)).id}`;
  const was = (await admin.req(url)).json;
  const edit = (over, stores = []) => admin.req(url, { method: "PUT", body: { ...was.form, mrp: Number(was.form.mrp), gstPct: Number(was.form.gstPct), ...over, stores } });
  ok(was.form.name === med.name && was.stores.length > 0, "admin opens one product with its stores");
  const low = await edit({ mrp: 100 });
  ok(low.status === 400 && /more than the MRP/.test(low.json.error.message), "an MRP below a store price is refused");
  const all = was.stores.map((x) => ({ inventoryId: x.inventoryId, price: 90, stock: { from: x.stock, to: 7 } }));
  const good = await edit({ name: `Test Edited Tonic ${tag}`, mrp: 100, packSize: "200 ml", brand: "Test Brand", composition: "Test Salt", rxRequired: true }, all);
  ok(good.status === 200 && good.json.listed === true, "admin edits name, prices and stock together");
  const now = (await admin.req(url)).json;
  ok(now.form.packSize === "200 ml" && now.form.brand === "Test Brand" && now.form.composition === "Test Salt" && now.form.rxRequired === true && now.slug === was.slug && now.stores.every((x) => x.price === "90.00" && x.stock === 7), "the edit is saved and the address of the page stays the same");
  ok((await find(`Test Edited Tonic ${tag}`))?.packSize === "200 ml", "the shop finds it by the new name at once");
  const late = await edit({ mrp: 100, name: "Must not be saved" }, all);
  ok(late.status === 409 && (await admin.req(url)).json.form.name.startsWith("Test Edited"), "stock that changed meanwhile is not overwritten, and nothing else is saved");
  ok((await edit({ categoryId: 999999 })).status === 400 && (await edit({ imageUrl: "javascript:alert(1)" })).status === 400, "a wrong category or picture address is refused");
  ok((await cust.req(url)).status >= 401, "a customer can't open the product editor");
  const same = await admin.req("/api/v1/admin/catalogue/import", { body: { rows: [item({ category: "Fever" })] } });
  ok(same.json.imported === 0 && same.json.errors?.length === 1, "the same item can't be taken over by Medicine (the default section)");
  const store = { business_name: `Test Store ${tag}`, owner_name: "Test Owner", phone: `9${String(Date.now()).slice(-9)}`, email: `store-${tag}@example.com`, address: "1 Test Road", lat: "26.852", lng: "80.947" };
  const noLicence = await admin.req("/api/v1/admin/vendors/import", { body: { sectionId: 1, rows: [store] } });
  ok(noLicence.json.added?.length === 0 && /licence/.test(noLicence.json.errors[0].message), "a pharmacy without a drug licence is refused");
  const stores = await admin.req("/api/v1/admin/vendors/import", { body: { sectionId: 2, rows: [store, store] } });
  ok(stores.json.added?.length === 1 && /already exists/.test(stores.json.errors[0].message), "a grocery store is added once");
  const owner = new Client();
  const signIn = await owner.req("/api/v1/auth/login", { body: { email: store.email, password: stores.json.added?.[0]?.password, portal: "vendor" } });
  ok(signIn.status === 200, "the store signs in with its new password");
  const stock = await owner.req("/api/v1/vendor/inventory");
  ok(stock.status === 200 && stock.json.items?.every((x) => !/paracetamol/i.test(x.name)), "it sees grocery items only");
  const foreign = await owner.req("/api/v1/vendor/inventory", { method: "PUT", body: { productId: picks[0].id, price: 1, stock: 1 } });
  ok(foreign.status === 400, "it can't stock a medicine");

  const support = new Client();
  await support.req("/api/v1/auth/login", { body: { email: "support@medical.local", password: "Support@123" } });
  const sp = await support.req("/api/v1/admin/actions", { body: { action: "payout.create", name: "x", basePay: 1, includedKm: 1, perKm: 1, orderValuePct: 0, minPayout: 1, peakMultiplier: 1, weekendBonus: 0, weatherBonus: 0, waitingFreeMins: 0, waitingPerMin: 0, cancellationComp: 0, returnComp: 0 } });
  ok(sp.status === 403, "support staff cannot change payout rules (permission-based)");
  const sv = await support.req("/api/v1/admin/vendors/import", { body: { sectionId: 2, rows: [store] } });
  ok(sv.status === 403, "support staff cannot upload stores");

  const pages = ["/", "/medicines", "/lab-tests", "/doctors", "/wellness", "/sitemap.xml", "/robots.txt", "/manifest.webmanifest"];
  for (const p of pages) {
    const r = await fetch(BASE + p);
    ok(r.status === 200, `GET ${p} → ${r.status}`);
  }
  const privateHdr = await fetch(BASE + "/admin", { redirect: "manual" });
  ok((privateHdr.headers.get("x-robots-tag") ?? "").includes("noindex"), "private portals send X-Robots-Tag: noindex");

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll end-to-end checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
