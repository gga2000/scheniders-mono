import { AlertTriangle } from "lucide-react";
import { repeatLines, type RepeatSummary } from "@/lib/topup-queue";

/**
 * A receipt whose transfer number or file is on a receipt that was already
 * credited (MD-03): who had it, and who may add it anyway. Staff can still
 * refuse it. The database refuses to credit it unless a super admin gives a
 * reason.
 */
export function ReceiptRepeatPanel({ repeats, canOverride }: { repeats: readonly RepeatSummary[]; canOverride: boolean }) {
  return (
    <div className="space-y-1 rounded-lg bg-red-500/10 px-2.5 py-2 text-xs text-[var(--ink-red)]" data-testid="payment-repeat">
      <p className="flex items-center gap-1 font-semibold">
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />
        Already credited
      </p>
      {repeatLines(repeats).map((line) => (
        <p key={line.id}>
          {line.intro}
          <bdi>{line.shop}</bdi>
          {line.shopNo}
          {line.after}
        </p>
      ))}
      <p className="text-foreground/80">
        {canOverride ? "You can add it anyway, with a reason." : "Only a super admin can add it. You can refuse it."}
      </p>
    </div>
  );
}
