import { Listing, type SP } from "@/components/shop/listing";
import { CategoryIcon } from "@/components/shop/icons";
import { categoryTree } from "@medical/core";
import Link from "next/link";

export const metadata = { title: "Buy medicines online", description: "Medicines and healthcare products from licensed pharmacies near you.", alternates: { canonical: "/medicines" } };

export default async function Medicines({ searchParams }: { searchParams: Promise<SP> }) {
  const [sp, tree] = await Promise.all([searchParams, categoryTree()]);
  const cats = tree.top;
  return (
    <div>
      <h1 className="mb-3 text-xl font-bold">Medicines & health products</h1>
      <div className="no-scrollbar -mx-4 mb-2 flex gap-2 overflow-x-auto px-4">
        {cats.map((c) => (
          <Link key={c.id} href={`/medicines/category/${c.slug}`} className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium">
            <CategoryIcon name={c.icon} className="size-3.5" /> {c.name}
          </Link>
        ))}
      </div>
      <Listing base="/medicines" sp={sp} />
    </div>
  );
}
