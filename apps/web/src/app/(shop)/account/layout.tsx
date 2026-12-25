import { AccountBack, AccountNav } from "@/components/account/nav";
import { requireUser } from "@/lib/session";

export const metadata = { robots: { index: false } };

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser({ next: "/account" });
  const contact = u.phone ? `+91 ${u.phone.slice(0, 5)} ${u.phone.slice(5)}` : (u.email ?? "");
  return (
    <div className="grid gap-4 md:grid-cols-[280px_1fr] md:gap-6">
      <AccountNav name={u.name} contact={contact} />
      <section className="min-w-0">
        <AccountBack />
        {children}
      </section>
    </div>
  );
}
