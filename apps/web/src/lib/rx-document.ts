import "server-only";
import type { consultDocument } from "@medical/core";

type Doc = NonNullable<Awaited<ReturnType<typeof consultDocument>>>;
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const when = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long", timeStyle: "short" }).format(new Date(d)) : "");

/** The prescription a doctor wrote after a call, as a page to read or print. */
export function rxDocument(c: Doc): string {
  const row = (label: string, value: unknown) => (value ? `<div class="r"><span>${label}</span><div>${esc(value)}</div></div>` : "");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Prescription ${esc(c.code)}</title><style>
body{margin:0;background:#f4f7f5;color:#14211a;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Devanagari",sans-serif}
main{max-width:720px;margin:0 auto;background:#fff;padding:28px 24px}
header{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;border-bottom:3px solid #17794a;padding-bottom:14px}
h1{margin:0;font-size:21px}h2{margin:24px 0 8px;font-size:17px}small,.r span{color:#5b6b62}
.r{display:grid;grid-template-columns:120px 1fr;gap:10px;padding:5px 0}.t{overflow-x:auto}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid #dfe7e2;vertical-align:top}th{font-size:13px;color:#5b6b62}
footer{margin-top:28px;border-top:1px solid #dfe7e2;padding-top:14px}
@media print{body{background:#fff}main{padding:0}}
</style></head><body><main>
<header><div><h1>${esc(c.doctorName)}</h1>${esc(c.doctorQualifications)}<br><small>Registration no. ${esc(c.doctorRegistration)}${c.doctorPhone ? ` · Phone ${esc(c.doctorPhone)}` : ""}</small></div><div><small>${esc(when(c.issuedAt))}<br>Order #${esc(c.code)}</small></div></header>
<h2>Patient</h2>${row("Name", c.patientName)}${row("Age and sex", `${c.patientAge} years, ${c.patientSex}`)}${row("Complaint", c.complaint)}${row("Diagnosis", c.diagnosis)}
<h2>Medicines</h2><div class="t"><table><thead><tr><th>Medicine</th><th>Dose</th><th>Days</th><th>Quantity</th></tr></thead><tbody>${(c.medicines ?? []).map((m) => `<tr><td><b>${esc(m.name)}</b></td><td>${esc(m.dose)}</td><td>${esc(m.days)}</td><td>${esc(m.qty)}</td></tr>`).join("")}</tbody></table></div>
${c.advice ? `<h2>Advice</h2><div style="white-space:pre-line">${esc(c.advice)}</div>` : ""}
<footer>Issued by <b>${esc(c.doctorName)}</b> after a phone consultation (telemedicine).<br><small>If you do not feel better or feel worse, see a doctor in person. In an emergency call 112.</small></footer>
</main></body></html>`;
}
