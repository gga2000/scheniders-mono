"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { formatIQD } from "@/lib/format";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { failureOf, sendJson } from "@/lib/send-json";
import { ReceiptRepeatPanel } from "@/components/payments/receipt-repeat-panel";
import { useConsoleLang, useT } from "@/lib/console-lang";
import {
  REJECT_REASON_MAX,
  TOPUP_QUEUE_KEY,
  TOPUP_MAX_IQD,
  TOPUP_MIN_IQD,
  alreadyDecidedText,
  creditedRepeatsOf,
  repeatReceiptAnswerSchema,
  type RepeatReceiptAnswer,
  type TopupDecision,
  type TopupQueueItem,
} from "@/lib/topup-queue";

/** The database found a receipt already credited that the list did not show (its own read of the stored file). */
class RepeatReceiptError extends Error {
  constructor(readonly answer: RepeatReceiptAnswer) {
    super("This receipt was already credited.");
  }
}

/**
 * Approve what arrived, or refuse with a reason the shop reads.
 * `canAddMore`: the login may top up wallets (super admins). Without it,
 * staff may credit up to the shop's own figure; the database refuses more.
 * The same logins alone may add a receipt that was already credited, with a
 * reason (the database checks admin_users too).
 */
export function ReceiptDecision({ row, canDecide, canAddMore }: { row: TopupQueueItem; canDecide: boolean; canAddMore: boolean }) {
  const t = useT();
  const lang = useConsoleLang();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState<number>(row.amount_iqd);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState<"approve" | "refuse" | null>(null);
  const [overrideReason, setOverrideReason] = useState("");
  const [foundByServer, setFoundByServer] = useState<RepeatReceiptAnswer | null>(null);
  const decide = useMutation({
    mutationFn: async (decision: TopupDecision) => {
      // A dropped connection or a gateway's 502/504 says the decision may have
      // been saved, as every other money screen does: "Decision failed: 504"
      // invited a second press (round 22). A second press is safe: it answers 409.
      const answer = await sendJson(`/api/wallet-topup-requests/${row.id}`, decision);
      // 409: it was decided first and nothing changed; say so, and the
      // refreshed list shows how it was decided.
      if (answer.status === 409) return alreadyDecidedText(answer.data, lang);
      // 422 with the earlier receipts: nothing was added. Show them, here.
      const repeat = answer.status === 422 ? repeatReceiptAnswerSchema.safeParse(answer.data) : null;
      if (repeat?.success) throw new RepeatReceiptError(repeat.data);
      if (!answer.ok) throw failureOf(answer.status, answer.data, t("The decision was not saved.", "القرار ما انحفظ."));
      return null;
    },
    onSuccess: (alreadyDecided) => {
      setConfirming(null);
      if (alreadyDecided) toast.info(alreadyDecided);
    },
    onError: (error) => {
      if (!(error instanceof RepeatReceiptError)) return;
      setFoundByServer(error.answer);
      setConfirming(null);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: TOPUP_QUEUE_KEY });
    },
  });

  if (!canDecide) return <p className="text-xs text-foreground/70">{t("Your login can see receipts but not decide them.", "حسابك يشوف الوصولات بس ما يكدر يقرر بيها.")}</p>;

  const amountOk = Number.isInteger(amount) && amount >= TOPUP_MIN_IQD && amount <= TOPUP_MAX_IQD;
  // The rule line under the box counts letters; so does the button (round 21, UX new 7).
  const reasonOk = isStaffReason(reason) && reason.trim().length <= REJECT_REASON_MAX;
  const differs = amountOk && amount !== row.amount_iqd;
  const overAsked = amountOk && amount > row.amount_iqd && !canAddMore;
  // What the list knows, or what the database found when staff pressed Add.
  const repeats = foundByServer ? foundByServer.repeats : creditedRepeatsOf(row);
  const repeated = repeats.length > 0;
  const overrideOk = isStaffReason(overrideReason) && overrideReason.trim().length <= REJECT_REASON_MAX;

  if (confirming) {
    const approve = confirming === "approve";
    return (
      <div className="flex flex-col items-end gap-2 text-right" data-testid="payment-confirm">
        <p className="max-w-64 text-xs font-semibold text-foreground">
          {approve
            ? t(
                `Add ${formatIQD(amount)} to ${row.business_name ?? "this shop"}'s wallet?`,
                `نضيف ${formatIQD(amount)} لمحفظة ${row.business_name ?? "هذا المتجر"}؟`,
              )
            : t("Refuse this receipt?", "نرفض هذا الوصل؟")}
        </p>
        {!approve && <p className="max-w-[16rem] text-xs text-foreground/70">{t("The shop will read:", "المتجر راح يقرا:")} “{reason.trim()}”</p>}
        {approve && repeated && (
          <div className="flex w-64 flex-col gap-1.5 text-left">
            <p className="text-xs text-[var(--ink-red)]">
              {t(
                "It was already credited. Say why it is added again; this goes in the staff log.",
                "هذا انضاف من قبل. كول ليش ينضاف مرة ثانية؛ هذا يروح لسجل الموظفين.",
              )}
            </p>
            <StaffReasonInput value={overrideReason} onChange={setOverrideReason} placeholder={t("Why add it again?", "ليش تضيفه مرة ثانية؟")} />
          </div>
        )}
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setConfirming(null)} className="rounded-lg border border-[var(--card-border)] px-2.5 py-1 text-xs">
            {t("Back", "رجوع")}
          </button>
          <button
            type="button"
            disabled={decide.isPending || (approve && repeated && !overrideOk)}
            onClick={() =>
              decide.mutate(
                approve
                  ? { approve: true, amount, ...(repeated ? { override_reason: overrideReason.trim() } : {}) }
                  : { approve: false, reason: reason.trim() },
              )
            }
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50 ${approve ? "bg-emerald-700 hover:bg-emerald-800" : "bg-rose-700 hover:bg-rose-800"}`}
          >
            {decide.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
            {approve ? t("Yes, add it", "إي، ضيفه") : t("Yes, refuse", "إي، ارفض")}
          </button>
        </div>
        {decide.isError && <p className="text-xs text-[var(--ink-red)]">{decide.error.message}</p>}
      </div>
    );
  }

  if (refusing) {
    return (
      <div className="flex w-64 flex-col gap-2">
        <StaffReasonInput rows={3} value={reason} onChange={setReason} placeholder={t("Why? The shop will read this", "ليش؟ المتجر راح يقرا هذا")} />
        <div className="flex justify-end gap-1.5">
          <button type="button" onClick={() => setRefusing(false)} className="rounded-lg border border-[var(--card-border)] px-2.5 py-1 text-xs">
            {t("Back", "رجوع")}
          </button>
          <button
            type="button"
            disabled={!reasonOk}
            onClick={() => setConfirming("refuse")}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-40"
          >
            <X className="w-3 h-3" />
            {t("Refuse", "ارفض")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-64 flex-col gap-2">
      {repeated && <ReceiptRepeatPanel repeats={repeats} canOverride={canAddMore} />}
      <label
        className="text-xs font-semibold text-foreground/70"
        htmlFor={`amount-${row.id}`}
      >
        {t("Amount that arrived", "المبلغ اللي وصل")}
      </label>
      <input
        id={`amount-${row.id}`}
        type="number"
        inputMode="numeric"
        min={TOPUP_MIN_IQD}
        max={TOPUP_MAX_IQD}
        step={1000}
        value={Number.isNaN(amount) ? "" : amount}
        onChange={(e) => setAmount(e.target.valueAsNumber)}
        className="w-full rounded-xl bg-white/80 px-3 py-1.5 text-sm font-semibold tabular-nums ring-1 ring-foreground/10 outline-none focus:ring-foreground/30 dark:bg-white/10"
      />
      {amountOk && (
        <p className="text-right text-[13px] tabular-nums text-foreground/70" data-testid="amount-read">
          {formatIQD(amount)}
        </p>
      )}
      {overAsked ? (
        <p className="text-xs text-[var(--ink-red)]">
          {t(
            `The shop said ${formatIQD(row.amount_iqd)}. More than that needs a super admin.`,
            `المتجر كال ${formatIQD(row.amount_iqd)}. أكثر من هذا يحتاج سوبر أدمن.`,
          )}
        </p>
      ) : (
        differs && <p className="text-xs text-[var(--ink-amber)]">
            {t(
              `The shop said ${formatIQD(row.amount_iqd)}. The shop will see what you add.`,
              `المتجر كال ${formatIQD(row.amount_iqd)}. المتجر راح يشوف شكد تضيف.`,
            )}
          </p>
      )}
      {!amountOk && <p className="text-xs text-[var(--ink-red)]">{t("Between 1,000 and 10,000,000 IQD.", "بين 1,000 و 10,000,000 IQD.")}</p>}
      <div className="flex justify-end gap-1.5">
        <button
          type="button"
          onClick={() => setRefusing(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-red)] hover:bg-red-500/10"
        >
          <X className="w-3 h-3" />
          {t("Refuse", "ارفض")}
        </button>
        <button
          type="button"
          disabled={!amountOk || overAsked || (repeated && !canAddMore)}
          onClick={() => setConfirming("approve")}
          className="inline-flex items-center gap-1 rounded-lg bg-foreground px-2.5 py-1.5 text-xs font-semibold text-background hover:opacity-90 disabled:opacity-40"
          data-testid="payment-approve"
        >
          <Check className="w-3 h-3" />
          {amountOk ? t(`Add ${formatIQD(amount)}`, `ضيف ${formatIQD(amount)}`) : t("Add", "ضيف")}
        </button>
      </div>
    </div>
  );
}
