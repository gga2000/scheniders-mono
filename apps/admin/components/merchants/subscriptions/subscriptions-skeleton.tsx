import { cn } from "@/lib/utils";
import { SubscriptionSheetHead } from "./subscription-sheet";

function Bar({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded bg-foreground/[0.07]", className)} />;
}

/** The Subscription cards while they load: the card's own size and columns, so nothing jumps when the shops land. */
export function SubscriptionCardsSkeleton() {
  return Array.from({ length: 5 }, (_, i) => (
    <div key={i} className="flex h-[166px] items-stretch gap-4 overflow-hidden rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)]">
      <div className="w-2.5 shrink-0 bg-foreground/[0.07]" />
      <div className="w-[240px] shrink-0 py-4 pl-6">
        <div className="flex items-center gap-2.5">
          <Bar className="h-11 w-11 rounded-xl" />
          <div className="space-y-2">
            <Bar className="h-4 w-32" />
            <Bar className="h-3.5 w-20" />
          </div>
        </div>
        <Bar className="mt-4 h-6 w-28 rounded-full" />
        <Bar className="mt-2 h-3.5 w-24" />
      </div>
      <div className="flex-1 space-y-3 py-5">
        <Bar className="h-3.5 w-40" />
        <Bar className="h-3.5 w-48" />
        <Bar className="h-3.5 w-32" />
      </div>
      <div className="w-[108px] shrink-0 space-y-3 py-5">
        <Bar className="h-3.5 w-20" />
        <Bar className="h-6 w-14" />
        <Bar className="h-3.5 w-24" />
      </div>
      <div className="flex w-[152px] shrink-0 flex-col items-end gap-3 py-5">
        <Bar className="h-3.5 w-20" />
        <Bar className="h-6 w-28" />
        <Bar className="h-3.5 w-24" />
      </div>
      <div className="w-[252px] shrink-0 py-4 pr-4">
        <Bar className="ml-auto h-5 w-24" />
        <Bar className="mt-3 h-[84px] w-full rounded-2xl" />
      </div>
    </div>
  ));
}

/** The Subscription sheet while it loads: its real header over rows of the same height. */
export function SubscriptionSheetSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]">
      <table className="w-full text-sm">
        <SubscriptionSheetHead />
        <tbody>
          {Array.from({ length: 8 }, (_, i) => (
            <tr key={i} className="h-[58px] border-b border-[var(--card-border)] last:border-0">
              {["w-4", "w-36", "w-24", "w-20", "ml-auto w-20", "ml-auto w-16", "ml-auto w-8", "w-28", "w-9"].map((width, cell) => (
                <td key={cell} className="px-2">
                  <Bar className={cn("h-4", width)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
