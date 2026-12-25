"use client";

import { AlertTriangle } from "lucide-react";
import { repeatLines, type RepeatSummary } from "@/lib/topup-queue";
import { useConsoleLang, useT } from "@/lib/console-lang";

/**
 * A receipt whose transfer number or file is on a receipt that was already
 * credited (MD-03): who had it, and who may add it anyway. Staff can still
 * refuse it. The database refuses to credit it unless a super admin gives a
 * reason.
 */
export function ReceiptRepeatPanel({ repeats, canOverride, now }: { repeats: readonly RepeatSummary[]; canOverride: boolean; now: number }) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <div className="space-y-1 rounded-xl bg-red-500/10 px-3 py-2.5 text-[13px] text-[var(--ink-red)]" data-testid="payment-repeat">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
        {t("Already added", "انضاف من قبل")}
      </p>
      {repeatLines(repeats, new Date(now), lang).map((line) => (
        <p key={line.id}>
          {line.intro}
          {line.shop && <bdi className="font-semibold">{line.shop}</bdi>}
          {line.shopNo}
          {line.after}
        </p>
      ))}
      <p className="text-foreground/80">
        {canOverride
          ? t("You can add it anyway, with a reason.", "تكدر تضيفه رغم هذا، مع سبب.")
          : t("Only a super admin can add it again.", "بس السوبر أدمن يكدر يضيفه مرة ثانية.")}
      </p>
    </div>
  );
}
