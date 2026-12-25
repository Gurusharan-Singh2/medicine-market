/** Loading placeholders shown instantly while a page is fetched (route-level loading.tsx). */
const S = ({ className = "" }: { className?: string }) => <div className={`animate-pulse rounded-xl bg-[#e6ebe8] ${className}`} />;

export function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-line bg-white p-2.5">
      <S className="aspect-square w-full" />
      <S className="mt-3 h-3 w-16" />
      <S className="mt-2 h-4 w-11/12" />
      <S className="mt-1.5 h-4 w-2/3" />
      <div className="mt-3 flex items-center justify-between">
        <S className="h-5 w-12" />
        <S className="h-9 w-[72px]" />
      </div>
    </div>
  );
}

export function GridSkeleton({ n = 12, className = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7" }: { n?: number; className?: string }) {
  return <div className={`grid gap-3 ${className}`}>{Array.from({ length: n }, (_, i) => <CardSkeleton key={i} />)}</div>;
}

export function RailSkeleton() {
  return (
    <div>
      <S className="mb-3 h-6 w-44" />
      <div className="flex gap-3 overflow-hidden">{Array.from({ length: 7 }, (_, i) => <div key={i} className="w-[46%] shrink-0 sm:w-[30%] lg:w-[15.5%]"><CardSkeleton /></div>)}</div>
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading">
      <div className="flex gap-3 overflow-hidden">{[0, 1].map((i) => <S key={i} className="h-48 w-[92%] shrink-0 rounded-2xl md:h-52 md:w-[calc(50%-6px)] xl:h-56" />)}</div>
      <div className="grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <S key={i} className="h-24 rounded-2xl md:h-32" />)}</div>
      <RailSkeleton />
      <RailSkeleton />
    </div>
  );
}

export function ProductSkeleton() {
  return (
    <div className="rounded-3xl bg-white p-4 md:p-8" aria-busy="true" aria-label="Loading product">
      <S className="mb-5 h-5 w-20" />
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-[1.1fr_1fr_360px] xl:gap-8">
        <div className="flex flex-col-reverse gap-3 md:flex-row md:gap-5">
          <div className="flex gap-2 md:flex-col">{[0, 1, 2, 3].map((i) => <S key={i} className="size-16 md:size-[72px]" />)}</div>
          <S className="aspect-square flex-1" />
        </div>
        <div className="space-y-3">
          <S className="h-6 w-40" />
          <S className="h-8 w-11/12" />
          <S className="h-5 w-1/2" />
          <S className="h-5 w-32" />
          <S className="mt-6 h-24 w-full" />
        </div>
        <S className="h-72 w-full rounded-2xl md:col-start-2 xl:col-start-3 xl:row-start-1" />
      </div>
    </div>
  );
}

export function CategorySkeleton() {
  return (
    <div className="rounded-2xl bg-white" aria-busy="true" aria-label="Loading">
      <div className="border-b border-line p-4"><S className="h-6 w-48" /></div>
      <div className="flex">
        <div className="hidden w-48 shrink-0 space-y-3 border-r border-line p-3 sm:block md:w-60">{Array.from({ length: 7 }, (_, i) => <S key={i} className="h-12" />)}</div>
        <div className="w-[76px] shrink-0 space-y-3 border-r border-line p-2 sm:hidden">{Array.from({ length: 6 }, (_, i) => <S key={i} className="h-16" />)}</div>
        <div className="min-w-0 flex-1 p-3"><GridSkeleton n={10} className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7" /></div>
      </div>
    </div>
  );
}
