/** The page's shape while the first read runs: the dark band, the table and the side card, still. */
export function PlansSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="h-9 w-64 rounded-xl bg-foreground/[0.06] motion-safe:animate-pulse" />
      <div className="h-[112px] rounded-[28px] bg-[#1E1E1E]/90 motion-safe:animate-pulse" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="h-[560px] rounded-3xl bg-foreground/[0.05] motion-safe:animate-pulse" />
        <div className="h-[320px] rounded-3xl bg-foreground/[0.05] motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
