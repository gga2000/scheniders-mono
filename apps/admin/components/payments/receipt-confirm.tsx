"use client";

import type { MouseEvent } from "react";
import { Loader2 } from "lucide-react";
import { DEAD_BUTTON } from "@/components/shared/kit";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { useT } from "@/lib/console-lang";
import { formatIQD } from "@/lib/format";
import { REJECT_REASON_MAX, type TopupDecision } from "@/lib/topup-queue";
import { cn } from "@/lib/utils";

/** The receipt's own buttons: every step of the decision. */
export const RECEIPT_BUTTON = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-[14px] font-semibold transition-colors";
export const RECEIPT_PLAIN = "border border-[var(--card-border)] hover:bg-foreground/5 disabled:opacity-50";

/** The first press of a double press only: the second landed on a button that had just taken its place. */
const once = (act: () => void) => (event: MouseEvent) => {
  if (event.detail <= 1) act();
};

/** The last step before money moves or the shop is refused: what will happen, and what to know before saying yes. */
export function ReceiptConfirm({
  decision,
  shop,
  repeated,
  why,
  onWhy,
  noNumber,
  saving,
  error,
  onBack,
  onYes,
}: {
  decision: { approve: true; amount: number } | { approve: false; reason: string };
  shop: string;
  /** Its transfer was added before: adding it again needs a reason, `why`. */
  repeated: boolean;
  why: string;
  onWhy: (why: string) => void;
  /** No transfer number is saved, so nothing could be held against the other receipts. */
  noNumber: boolean;
  saving: boolean;
  error: string | null;
  onBack: () => void;
  onYes: (decision: TopupDecision) => void;
}) {
  const t = useT();
  const { approve } = decision;
  const askWhy = approve && repeated;
  const whyOk = isStaffReason(why) && why.trim().length <= REJECT_REASON_MAX;
  return (
    <div className="space-y-2.5" data-testid="payment-confirm">
      <p className="text-sm font-semibold text-foreground">
        {approve
          ? t(`Add ${formatIQD(decision.amount)} to ${shop}'s wallet?`, `نضيف ${formatIQD(decision.amount)} لمحفظة ${shop}؟`)
          : t("Refuse this receipt?", "نرفض هذا الوصل؟")}
      </p>
      {!approve && <p className="name-dir break-words text-[13px] text-foreground/70">{t("The shop will read:", "المتجر راح يقرا:")} “{decision.reason}”</p>}
      {askWhy && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-[var(--ink-red)]">
            {t(
              "This transfer was already added. Say why it is added again; this goes in the staff log.",
              "هالتحويل انضاف من قبل. كول ليش ينضاف مرة ثانية؛ هذا يروح لسجل الموظفين.",
            )}
          </p>
          <StaffReasonInput value={why} onChange={onWhy} placeholder={t("Why add it again?", "ليش تضيفه مرة ثانية؟")} />
        </div>
      )}
      {approve && !repeated && noNumber && (
        <p className="rounded-xl bg-amber-500/12 px-3 py-2 text-[13px] text-[var(--ink-amber)]" data-testid="payment-no-number">
          {t("No transfer number, so we cannot tell if this transfer was used before.", "ماكو رقم تحويل، فما نعرف إذا هالتحويل مستعمل من قبل.")}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={saving} onClick={onBack} className={cn(RECEIPT_BUTTON, RECEIPT_PLAIN)}>
          {t("Back", "رجوع")}
        </button>
        <button
          type="button"
          disabled={saving || (askWhy && !whyOk)}
          onClick={once(() => onYes(askWhy ? { ...decision, override_reason: why.trim() } : decision))}
          aria-busy={saving}
          className={cn(RECEIPT_BUTTON, "flex-1 text-white", DEAD_BUTTON, approve ? "bg-emerald-700 hover:bg-emerald-800" : "bg-rose-700 hover:bg-rose-800")}
        >
          {saving && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />}
          {approve ? t("Yes, add it", "إي، ضيفه") : t("Yes, refuse", "إي، ارفض")}
        </button>
      </div>
      {error && <p className="text-xs text-[var(--ink-red)]">{error}</p>}
    </div>
  );
}
