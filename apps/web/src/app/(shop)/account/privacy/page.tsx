import { Card } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { DeleteAccount } from "./client";
import Link from "next/link";

export default async function Privacy() {
  await requireUser({ next: "/account/privacy" });
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">Privacy & consent</h1>
      <Card className="space-y-2 p-4 text-sm text-ink-2">
        <p>We process your phone number, addresses, orders, prescriptions and lab reports to provide our services. Prescriptions and reports are stored privately and shared only with the pharmacist or lab handling your request.</p>
        <p>Delivery partners see only the pickup pharmacy, your address, first name and phone number while they deliver your order, and the amount to collect — never your medicines, prescriptions or reports.</p>
        <p>Read the <Link className="font-semibold text-brand-600" href="/legal/privacy-policy">privacy policy (draft)</Link>.</p>
      </Card>
      <Card className="p-4 text-sm">
        <h2 className="mb-1 font-bold text-danger">Delete my account</h2>
        <p className="mb-3 text-ink-2">Your account will be locked immediately. Personal data is deleted after records we&apos;re legally required to keep (e.g. tax invoices, prescription records) reach the end of their retention period.</p>
        <DeleteAccount />
      </Card>
    </div>
  );
}
