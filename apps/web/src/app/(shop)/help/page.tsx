import { LoginLink } from "@/components/client/login-link";
import { ProductThumb } from "@/components/shop/product-card";
import { Card } from "@/components/ui";
import { currentUser } from "@/lib/api";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { getSetting, shownContact } from "@medical/core";
import { db, orderItems, orders, products } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import { ChevronDown, ChevronRight, Mail, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { HelpForm } from "./form";

export const metadata = { title: "Help & support", description: "Get help with an order, a prescription, a payment or a lab test.", alternates: { canonical: "/help" } };

const QUESTIONS: [string, string][] = [
  ["Where is my order?", "Open My orders and choose the order. You see every step there, and a map while the delivery partner is on the way."],
  ["How do I cancel an order?", "Open the order and tap Cancel order. You can cancel until it is packed. Money you paid online goes back to the way you paid."],
  ["Which medicines need a prescription?", "Those with the Rx mark. Upload a photo or PDF at checkout. A pharmacist checks it before the medicines are sent."],
  ["My prescription was not accepted. What now?", "The order page tells you why. Usually the photo is not clear, or the doctor's name or the date is missing. Upload it again."],
  ["An item is missing, wrong or damaged.", "Open the order, tap Report a problem and choose what happened. Keep the pack, please."],
  ["What is the delivery code?", "You see it on the order page when your order is on the way. Tell it to the delivery partner only when you have the package in your hands."],
];

export default async function Help() {
  const [user, brand] = await Promise.all([currentUser(), getSetting("brand")]);
  const { phone, whatsapp, email } = shownContact(brand);
  const [last] = user ? await db.select().from(orders).where(eq(orders.userId, user.id)).orderBy(desc(orders.id)).limit(1) : [];
  const pics = last ? await db.select({ name: products.name, form: products.form, imageUrl: products.imageUrl }).from(orderItems).innerJoin(products, eq(products.id, orderItems.productId)).where(eq(orderItems.orderId, last.id)).limit(3) : [];
  const ways = [
    phone && { href: `tel:${phone.replace(/[^\d+]/g, "")}`, label: "Call us", text: phone, icon: Phone, tint: "bg-[#d5eee0] text-[#0d4a2b]" },
    whatsapp && { href: `https://wa.me/${whatsapp.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}`, label: "WhatsApp", text: whatsapp, icon: MessageCircle, tint: "bg-[#dcf5dd] text-[#0f5a25]" },
    email && { href: `mailto:${email}`, label: "Email", text: email, icon: Mail, tint: "bg-[#d9ecff] text-[#123f6b]" },
  ].filter((x) => !!x);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">How can we help?</h1>
        <p className="mt-1 text-[15px] text-ink-2">Choose your order, read the answers below, or write to us.</p>
      </div>
      {last && (
        <Link href={`/account/orders/${last.code}#help`} className="block">
          <Card className="flex items-center gap-3 rounded-2xl p-4 hover:border-brand-500">
            <span className="flex shrink-0">{pics.map((p, n) => <span key={n} className={`w-12 overflow-hidden rounded-xl border border-line bg-white p-0.5 ${n ? "-ml-5" : ""}`}><ProductThumb name={p.name} form={p.form} imageUrl={p.imageUrl} className="h-10" /></span>)}</span>
            <span className="min-w-0 flex-1"><b className="block">Help with your last order</b><span className="block truncate text-sm text-ink-3">{statusLabel(last.status)}, {inr(last.total)}, {fmtDate(last.createdAt, false)}</span></span>
            <ChevronRight className="size-5 text-ink-3" aria-hidden />
          </Card>
        </Link>
      )}
      {ways.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
          {ways.map((w) => (
            <a key={w.label} href={w.href} className={`min-w-0 rounded-2xl p-4 ${w.tint}`}>
              <w.icon className="size-6" aria-hidden /><b className="mt-3 block">{w.label}</b><span className="block truncate text-sm">{w.text}</span>
            </a>
          ))}
        </div>
      )}
      <Card className="divide-y divide-line rounded-2xl px-4">
        {QUESTIONS.map(([q, a]) => (
          <details key={q} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">{q}<ChevronDown className="size-5 shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden /></summary>
            <p className="pb-4 text-[15px] leading-relaxed text-ink-2">{a}</p>
          </details>
        ))}
      </Card>
      <Card className="rounded-2xl p-4 md:p-5">
        <h2 className="font-bold">Write to us</h2>
        {user ? <HelpForm /> : <p className="mt-1 text-[15px] text-ink-2"><LoginLink className="font-semibold text-brand-700 underline underline-offset-2">Log in</LoginLink> to send a message, so that we can see your orders and answer you.</p>}
      </Card>
      <p className="text-sm text-ink-3">Not happy with our answer? See <Link href="/legal/grievance" className="underline underline-offset-2">Grievance redressal</Link>.</p>
    </div>
  );
}
