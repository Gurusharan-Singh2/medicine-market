import { Card } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate } from "@/lib/utils";
import { addresses, db, orders, prescriptions, users, wishlist } from "@medical/database";
import { eq, sql } from "drizzle-orm";
import { FileUp, Heart, MapPin, Package, FileText } from "lucide-react";
import Link from "next/link";
import { ProfileInfo } from "@/app/(shop)/account/profile-info";

/** The profile page: at /account on wide screens (beside the menu), at /account/profile on phones. */
export async function ProfileView() {
  const u = await requireUser({ next: "/account" });
  const [[me], [counts]] = await Promise.all([
    db.select().from(users).where(eq(users.id, u.id)).limit(1),
    db.select({
      orders: sql<number>`(SELECT COUNT(*) FROM ${orders} WHERE user_id = ${u.id})`,
      active: sql<number>`(SELECT COUNT(*) FROM ${orders} WHERE user_id = ${u.id} AND status NOT IN ('delivered','cancelled','returned_to_vendor'))`,
      addresses: sql<number>`(SELECT COUNT(*) FROM ${addresses} WHERE user_id = ${u.id})`,
      rx: sql<number>`(SELECT COUNT(*) FROM ${prescriptions} WHERE user_id = ${u.id})`,
      wish: sql<number>`(SELECT COUNT(*) FROM ${wishlist} WHERE user_id = ${u.id})`,
    }).from(sql`DUAL`),
  ]);
  const c = Object.fromEntries(Object.entries(counts ?? {}).map(([k, v]) => [k, Number(v)]));
  const tiles = [
    { href: "/account/orders", label: "Orders", value: c.orders, hint: c.active ? `${c.active} in progress` : "View history", icon: Package },
    { href: "/account/addresses", label: "Saved addresses", value: c.addresses, hint: "Manage", icon: MapPin },
    { href: "/account/prescriptions", label: "Prescriptions", value: c.rx, hint: "Uploaded", icon: FileText },
    { href: "/account/wishlist", label: "Wishlist", value: c.wish, hint: "Products you like", icon: Heart },
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold md:text-2xl">Profile details</h1>
      <Card className="p-4 md:p-6">
        <h2 className="mb-1 font-bold">Personal information</h2>
        <p className="mb-3 text-xs text-ink-3">Member since {fmtDate(me!.createdAt, false)}</p>
        <ProfileInfo name={me!.name} email={me!.email} phone={me!.phone} marketing={me!.marketingConsent} />
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href} className="flex items-center gap-3 rounded-card border border-line bg-white p-4 shadow-card hover:border-brand-200">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><t.icon className="size-5" /></span>
            <span className="min-w-0">
              <span className="block text-lg font-bold leading-tight">{t.value}</span>
              <span className="block truncate text-xs font-medium text-ink-2">{t.label}</span>
              <span className="block truncate text-[11px] text-ink-3">{t.hint}</span>
            </span>
          </Link>
        ))}
      </div>
      <div className="flex flex-col items-start gap-3 rounded-card border border-brand-200 bg-gradient-to-r from-brand-50 to-teal-50 p-5 sm:flex-row sm:items-center">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-card"><FileUp className="size-6" /></span>
        <div className="flex-1">
          <div className="text-lg font-bold">Have a prescription?</div>
          <p className="text-sm text-ink-2">Upload it once — a pharmacist verifies it and you can reorder your medicines anytime.</p>
        </div>
        <Link href="/prescriptions/upload" className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700">Upload prescription</Link>
      </div>
    </div>
  );
}
