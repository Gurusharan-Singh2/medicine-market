import { route } from "@/lib/api";
import { BRAND } from "@/lib/utils";
import { can, includedGst, notFound, toPaise, fromPaise } from "@medical/core";
import { db, orderItems, orders, vendors, vendorLicences } from "@medical/database";
import { eq } from "drizzle-orm";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Printable tax invoice (HTML → "Save as PDF"). Format is a draft pending CA/GST review. */
export const GET = route({ auth: true }, async ({ user, params }) => {
  const [o] = await db.select().from(orders).where(eq(orders.code, params.code ?? "")).limit(1);
  if (!o || (o.userId !== user!.id && !can(user!.role, "orders.view_all"))) throw notFound();
  if (o.status !== "delivered") throw notFound("Invoice is available after delivery");
  const [v] = await db.select().from(vendors).where(eq(vendors.id, o.vendorId!)).limit(1);
  const [lic] = await db.select().from(vendorLicences).where(eq(vendorLicences.vendorId, o.vendorId!)).limit(1);
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, o.id));
  const addr = o.addressSnapshot as Record<string, string>;
  const rows = items
    .map((i) => {
      const gross = toPaise(i.unitPrice) * i.qty;
      const gst = includedGst(gross, i.gstPct);
      return `<tr><td>${esc(i.name)}<br><small>${esc(i.packSize)} · Batch ${esc(i.batchNo ?? "-")} · Exp ${esc(i.expiry ?? "-")}</small></td><td>${i.qty}</td><td>${esc(i.mrp)}</td><td>${esc(i.unitPrice)}</td><td>${fromPaise(gross - gst)}</td><td>${Number(i.gstPct)}% (${fromPaise(gst)})</td><td>${fromPaise(gross)}</td></tr>`;
    })
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(o.code)}</title><meta name="robots" content="noindex"><style>body{font:13px system-ui;margin:24px;color:#12211a}table{width:100%;border-collapse:collapse;margin-top:12px}td,th{border:1px solid #dde3df;padding:6px;text-align:left}th{background:#f5f7f6}.r{text-align:right}.muted{color:#6f7d76}.draft{background:#fff7e6;color:#b45309;padding:6px 10px;border-radius:6px}</style></head><body>
<p class="draft">Development invoice — format to be validated by a GST professional before production use.</p>
<h2>Tax Invoice</h2><p><b>${esc(v?.businessName)}</b><br>${esc(v?.address)}<br>GSTIN: ${esc(v?.gstin ?? "-")} · Drug licence: ${esc(lic?.licenceNo ?? "-")}</p>
<p>Invoice no: ${esc(o.code)} · Date: ${new Date(o.deliveredAt ?? o.createdAt).toLocaleDateString("en-IN")}<br>Bill to: ${esc(addr.recipientName)}, ${esc(addr.line1)}, ${esc(addr.city)} ${esc(addr.pincode)}</p>
<table><tr><th>Item</th><th>Qty</th><th>MRP</th><th>Rate</th><th>Taxable</th><th>GST</th><th>Amount</th></tr>${rows}</table>
<table><tr><td>${!o.couponCode ? "Refill" : /^SPIN/.test(o.couponCode) ? "Spin gift" : "Coupon"} discount</td><td class="r">-${esc(o.discount)}</td></tr><tr><td>Delivery fee (${esc(BRAND)})</td><td class="r">${esc(o.deliveryFee)}</td></tr><tr><td>Platform fee (${esc(BRAND)})</td><td class="r">${esc(o.platformFee)}</td></tr>${Number(o.smallCartFee) > 0 ? `<tr><td>Small cart charge (${esc(BRAND)})</td><td class="r">${esc(o.smallCartFee)}</td></tr>` : ""}<tr><td>Tip</td><td class="r">${esc(o.tip)}</td></tr>${Number(o.donation) > 0 ? `<tr><td>Donation (not part of the taxable supply)</td><td class="r">${esc(o.donation)}</td></tr>` : ""}<tr><th>Total paid (${esc(o.paymentMethod.toUpperCase())})</th><th class="r">₹${esc(o.total)}</th></tr></table>
<p class="muted">Prices are inclusive of GST (total GST ₹${esc(o.taxIncluded)}). Medicines dispensed by the pharmacy named above. Marketplace operated by ${esc(BRAND)}.</p><script>window.print&&setTimeout(()=>window.print(),400)</script></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
});
