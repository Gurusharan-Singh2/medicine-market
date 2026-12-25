import { GridSkeleton } from "@/components/shop/skeletons";
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Searching">
      <div className="mb-3 h-5 w-48 animate-pulse rounded bg-[#e6ebe8]" />
      <GridSkeleton />
    </div>
  );
}
