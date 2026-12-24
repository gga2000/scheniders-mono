import { SkeletonRows } from "@/components/shared/kit";

/** Grow's shape while its first read runs: the goal band, the writer, then the two cards. */
export function GrowSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="h-[118px] rounded-[22px] bg-[#1E1E1E]/90 motion-safe:animate-pulse" />
      <SkeletonRows count={1} row="h-[480px]" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <SkeletonRows count={1} row="h-72" />
        <SkeletonRows count={1} row="h-72" />
      </div>
    </div>
  );
}
