import { EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { addresses, db } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import { MapPin } from "lucide-react";
import { AddressList } from "./client";

export const metadata = { title: "My addresses" };

export default async function Addresses() {
  const u = await requireUser({ next: "/account/addresses" });
  const rows = await db.select().from(addresses).where(eq(addresses.userId, u.id)).orderBy(desc(addresses.isDefault), desc(addresses.id));
  const list = rows.map((a) => ({ id: a.id, label: a.label, recipientName: a.recipientName, phone: a.phone, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, pincode: a.pincode, lat: Number(a.lat), lng: Number(a.lng), isDefault: a.isDefault }));
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">My addresses</h1>
      <AddressList addresses={list} />
      {!list.length && <EmptyState icon={<MapPin className="size-6" />} title="No saved addresses" body="Add an address to speed up checkout." />}
    </div>
  );
}
