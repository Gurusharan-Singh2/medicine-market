import { Badge, Card } from "@/components/ui";
import { inr } from "@/lib/utils";
import { listLabTests } from "@medical/core";
import Link from "next/link";

export const metadata = { title: "Health checkup packages", description: "Full body, diabetes, heart, thyroid and senior citizen health packages with home collection.", alternates: { canonical: "/health-packages" } };

export default async function Packages() {
  const pk = await listLabTests({ packages: true });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Health checkup packages</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pk.map((t) => (
          <Link key={t.id} href={`/lab-tests/${t.slug}`}>
            <Card className="h-full bg-gradient-to-br from-teal-50 to-white p-4">
              <Badge tone="teal">{t.includes?.length} tests · {t.parameters} parameters</Badge>
              <h2 className="mt-2 font-bold">{t.name}</h2>
              <p className="mt-1 line-clamp-2 text-xs text-ink-3">{t.includes?.join(", ")}</p>
              <div className="mt-2 text-sm"><b>{t.minPrice ? inr(t.minPrice) : inr(t.mrp)}</b> <span className="text-xs text-ink-3 line-through">{inr(t.mrp)}</span></div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
