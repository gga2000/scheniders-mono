/** The page's shape while the first read runs: the dark band and eight rows, still. */
export function StatusSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="h-9 w-56 motion-safe:animate-pulse rounded-xl bg-foreground/[0.06]" />
      <div className="h-[132px] motion-safe:animate-pulse rounded-[28px] bg-[#1E1E1E]/90" />
      <div className="space-y-2">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-[68px] motion-safe:animate-pulse rounded-3xl bg-foreground/[0.05]" />
        ))}
      </div>
    </div>
  );
}
