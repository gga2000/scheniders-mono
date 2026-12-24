import { cn } from "@/lib/utils";

/**
 * A list's shape while its first read runs: still bars where the rows will be,
 * so the page does not jump when they come. `row` is one row's height.
 */
export function SkeletonRows({ count = 6, row = "h-14", className }: { count?: number; row?: string; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={cn("rounded-2xl bg-foreground/[0.05] motion-safe:animate-pulse", row)} />
      ))}
    </div>
  );
}
