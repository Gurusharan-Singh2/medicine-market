import { InfiniteList } from "@/components/client/infinite-list";
import { loadLabTests } from "@/lib/lists/shop";

export const metadata = { title: "Health checkup packages", description: "Full body, diabetes, heart, thyroid and senior citizen health packages with home collection.", alternates: { canonical: "/health-packages" } };

export default async function Packages() {
  const filter = { packages: true };
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Health checkup packages</h1>
      <InfiniteList id="packages" first={await loadLabTests(filter, 0)} load={loadLabTests.bind(null, filter)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" />
    </div>
  );
}
