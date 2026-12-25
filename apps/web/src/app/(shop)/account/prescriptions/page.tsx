import { Badge, EmptyState, LinkButton, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, statusLabel } from "@/lib/utils";
import { db, orders, prescriptions } from "@medical/database";
import { desc, eq, inArray } from "drizzle-orm";
import { FileText, Plus } from "lucide-react";
import { DeleteRx } from "./delete-rx";

export const metadata = { title: "My prescriptions" };

export default async function Rx() {
  const u = await requireUser({ next: "/account/prescriptions" });
  const rows = await db.select().from(prescriptions).where(eq(prescriptions.userId, u.id)).orderBy(desc(prescriptions.id));
  const linked = rows.length ? await db.select({ rx: orders.prescriptionId, code: orders.code }).from(orders).where(inArray(orders.prescriptionId, rows.map((r) => r.id))) : [];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold md:text-2xl">My prescriptions</h1>
        <LinkButton size="sm" href="/prescriptions/upload"><Plus className="size-4" /> Upload</LinkButton>
      </div>
      <p className="text-sm text-ink-3">Stored privately. Only you and the pharmacist verifying your order can view them.</p>
      {!rows.length && <EmptyState icon={<FileText className="size-6" />} title="No prescriptions yet" body="Upload a prescription to order prescription medicines." action={<LinkButton href="/prescriptions/upload">Upload prescription</LinkButton>} />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => {
          const orderCodes = linked.filter((l) => l.rx === r.id).map((l) => l.code);
          const isImage = r.mime.startsWith("image/");
          return (
            <article key={r.id} className="group">
              <div className="relative overflow-hidden rounded-card border border-line bg-white shadow-card">
                <a href={`/api/v1/files/prescription/${r.id}`} target="_blank" className="block aspect-[4/3] bg-bg-2" aria-label="Open prescription">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/v1/files/prescription/${r.id}`} alt="Prescription preview" className="size-full object-cover object-top" loading="lazy" />
                  ) : (
                    <span className="grid size-full place-items-center">
                      <span className="flex flex-col items-center gap-2 text-ink-3"><span className="grid size-16 place-items-center rounded-2xl bg-warn-bg text-2xl font-extrabold text-warn">Rx</span><span className="text-xs font-semibold">PDF · tap to open</span></span>
                    </span>
                  )}
                </a>
                <span className="absolute left-3 top-3"><Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge></span>
                {!orderCodes.length && <DeleteRx id={r.id} />}
              </div>
              <div className="mt-2 px-1">
                <div className="font-bold">{r.patientName ?? "Prescription"}</div>
                <div className="text-sm text-ink-3">Uploaded on {fmtDate(r.createdAt, false)}{r.doctorName ? ` · ${r.doctorName}` : ""}</div>
                {r.reviewReason && <div className="mt-1 text-xs text-warn">Pharmacist note: {r.reviewReason}</div>}
                {orderCodes.length > 0 && <div className="mt-1 text-xs text-ink-3">Used for order {orderCodes.map((c) => `#${c}`).join(", ")}</div>}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
