import { CategoryLayout } from "@/components/shop/category-layout";
import { Listing, type SP } from "@/components/shop/listing";
import { categoryTree } from "@medical/core";
import Link from "next/link";

export const metadata = { title: "Buy medicines online", description: "Medicines and healthcare products from licensed pharmacies near you.", alternates: { canonical: "/medicines" } };

/** All products, in the same layout as a category page. */
export default async function Medicines({ searchParams }: { searchParams: Promise<SP> }) {
  const [sp, tree] = await Promise.all([searchParams, categoryTree()]);
  return (
    <div className="-mx-4 md:mx-0">
      <CategoryLayout title="Medicines & health products" rail={tree.top} active={null} showAll crumbs={<><Link href="/">Home</Link> / <span className="text-ink-2">Medicines</span></>}>
        <Listing base="/medicines" sp={sp} />
      </CategoryLayout>
    </div>
  );
}
