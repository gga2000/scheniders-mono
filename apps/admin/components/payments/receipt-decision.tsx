"use client";

import { useState, type MouseEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCheck, Loader2, X } from "lucide-react";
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

interface ReceiptDecisionProps {
  row: TopupQueueItem;
  canDecide: boolean;
  canAddMore: boolean;
  /** This is the receipt on screen. Off it, a failed decision is said in a toast. */
  shown: boolean;
  /** It opened by itself a moment ago: a press meant for the one before does nothing. */
  resting: boolean;
  /** It left the queue while it was open: nothing here can decide it any more. */
  gone: boolean;
  /** The decision is saved: by this press, or (null) by one before it. */
  onDecided: (id: string, decision: TopupDecision | null) => Promise<void>;
  /** Puts a receipt that is gone away. */
  onLeave: () => void;
}

const FIELD_BUTTON = "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold";
const BACK = `${FIELD_BUTTON} border border-[var(--card-border)] hover:bg-foreground/5 disabled:opacity-50`;

/** The first press of a double press only: the second landed on a button that had just taken its place. */
const once = (act: () => void) => (event: MouseEvent) => {
  if (event.detail <= 1) act();
};

/**
 * Approve what arrived, or refuse with a reason the shop reads.
 * `canAddMore`: the login may top up wallets (super admins). Without it,
 * staff may credit up to the shop's own figure; the database refuses more.
 * The same logins alone may add a receipt that was already credited, with a
 * reason (the database checks admin_users too).
 */
export function ReceiptDecision({ row, canDecide, canAddMore, shown, resting, gone, onDecided, onLeave }: ReceiptDecisionProps) {
  const t = useT();
  const lang = useConsoleLang();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState<number>(row.amount_iqd);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState<"approve" | "refuse" | null>(null);
  const [overrideReason, setOverrideReason] = useState("");
  const [foundByServer, setFoundByServer] = useState<RepeatReceiptAnswer | null>(null);
  const shop = row.business_name ?? t("this shop", "هذا المتجر");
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
    onSuccess: async (alreadyDecided, decision) => {
      // The receipt leaves the screen with its answer, so the toast says what happened to it.
      if (alreadyDecided) toast.info(`${shop}: ${alreadyDecided}`);
      else if (decision.approve) {
        const added = formatIQD(decision.amount ?? row.amount_iqd);
        toast.success(t(`Added ${added} to ${shop}`, `انضاف ${added} لـ ${shop}`));
      } else toast.success(t(`Refused the receipt from ${shop}`, `انرفض وصل ${shop}`));
      await onDecided(row.id, alreadyDecided ? null : decision);
    },
    onError: (error) => {
      if (!shown) toast.error(`${shop}: ${error.message}`);
      if (!(error instanceof RepeatReceiptError)) return;
      setFoundByServer(error.answer);
      setConfirming(null);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: TOPUP_QUEUE_KEY });
    },
  });

  if (!canDecide) return <p className="text-xs text-foreground/70">{t("Your login can see receipts but not decide them.", "حسابك يشوف الوصولات بس ما يكدر يقرر بيها.")}</p>;

  // While the answer is on its way the queue may already have dropped it: that is this press at work.
  if (gone && !decide.isPending) {
    return (
      <div className="space-y-2.5 rounded-xl bg-foreground/[0.04] p-3" data-testid="receipt-gone">
        <p className="flex items-start gap-1.5 text-[13px] font-semibold text-foreground">
          <CheckCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="name-dir">{t("This receipt is no longer waiting", "هذا الوصل ما عاد ينتظر")}</span>
        </p>
        <p className="text-[13px] text-foreground/70">
          {t("It was already decided, here or by a colleague, so there is nothing to add.", "انحسم من قبل، من هنا أو من زميل، فماكو شي ينضاف.")}
        </p>
        <button type="button" onClick={onLeave} className={`${FIELD_BUTTON} bg-foreground text-background hover:opacity-90`}>
          {t("Go to the next one", "روح للي بعده")}
        </button>
      </div>
    );
  }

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
      <div className="space-y-2.5" data-testid="payment-confirm">
        <p className="text-sm font-semibold text-foreground">
          {approve
            ? t(
                `Add ${formatIQD(amount)} to ${shop}'s wallet?`,
                `نضيف ${formatIQD(amount)} لمحفظة ${shop}؟`,
              )
            : t("Refuse this receipt?", "نرفض هذا الوصل؟")}
        </p>
        {!approve && <p className="name-dir break-words text-[13px] text-foreground/70">{t("The shop will read:", "المتجر راح يقرا:")} “{reason.trim()}”</p>}
        {approve && repeated && (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs text-[var(--ink-red)]">
              {t(
                "It was already credited. Say why it is added again; this goes in the staff log.",
                "هذا انضاف من قبل. كول ليش ينضاف مرة ثانية؛ هذا يروح لسجل الموظفين.",
              )}
            </p>
            <StaffReasonInput value={overrideReason} onChange={setOverrideReason} placeholder={t("Why add it again?", "ليش تضيفه مرة ثانية؟")} />
          </div>
        )}
        <div className="flex gap-2">
          <button type="button" disabled={decide.isPending} onClick={() => setConfirming(null)} className={BACK}>
            {t("Back", "رجوع")}
          </button>
          <button
            type="button"
            disabled={decide.isPending || (approve && repeated && !overrideOk)}
            onClick={once(() =>
              decide.mutate(
                approve
                  ? { approve: true, amount, ...(repeated ? { override_reason: overrideReason.trim() } : {}) }
                  : { approve: false, reason: reason.trim() },
              ),
            )}
            className={`${FIELD_BUTTON} flex-1 text-white disabled:opacity-50 ${approve ? "bg-emerald-700 hover:bg-emerald-800" : "bg-rose-700 hover:bg-rose-800"}`}
          >
            {decide.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {approve ? t("Yes, add it", "إي، ضيفه") : t("Yes, refuse", "إي، ارفض")}
          </button>
        </div>
        {decide.isError && <p className="text-xs text-[var(--ink-red)]">{decide.error.message}</p>}
      </div>
    );
  }

  if (refusing) {
    return (
      <div className="space-y-2.5">
        <StaffReasonInput rows={3} value={reason} onChange={setReason} placeholder={t("Why? The shop will read this", "ليش؟ المتجر راح يقرا هذا")} />
        <div className="flex gap-2">
          <button type="button" onClick={() => setRefusing(false)} className={BACK}>
            {t("Back", "رجوع")}
          </button>
          <button
            type="button"
            disabled={!reasonOk}
            onClick={() => setConfirming("refuse")}
            className={`${FIELD_BUTTON} flex-1 bg-rose-700 text-white hover:bg-rose-800 disabled:opacity-40`}
          >
            <X className="h-3.5 w-3.5" />
            {t("Refuse", "ارفض")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {repeated && <ReceiptRepeatPanel repeats={repeats} canOverride={canAddMore} />}
      <div className="flex items-baseline justify-between gap-2">
        <label className="text-xs font-semibold text-foreground/70" htmlFor={`amount-${row.id}`}>
          {t("Amount that arrived", "المبلغ اللي وصل")}
        </label>
        {amountOk && (
          <p className="text-[13px] tabular-nums text-foreground/70" data-testid="amount-read">
            {formatIQD(amount)}
          </p>
        )}
      </div>
      <input
        id={`amount-${row.id}`}
        type="number"
        inputMode="numeric"
        min={TOPUP_MIN_IQD}
        max={TOPUP_MAX_IQD}
        step={1000}
        value={Number.isNaN(amount) ? "" : amount}
        onChange={(e) => setAmount(e.target.valueAsNumber)}
        className="w-full rounded-xl bg-white/80 px-3 py-1.5 text-base font-semibold tabular-nums ring-1 ring-foreground/10 outline-none focus:ring-foreground/30 dark:bg-white/10"
      />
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
      <div className="flex gap-2 pt-0.5">
        <button
          type="button"
          disabled={resting}
          onClick={() => setRefusing(true)}
          className={`${FIELD_BUTTON} border border-[var(--card-border)] text-[var(--ink-red)] hover:bg-red-500/10 disabled:opacity-40`}
        >
          <X className="h-3.5 w-3.5" />
          {t("Refuse", "ارفض")}
        </button>
        <button
          type="button"
          disabled={resting || !amountOk || overAsked || (repeated && !canAddMore)}
          onClick={() => setConfirming("approve")}
          className={`${FIELD_BUTTON} flex-1 bg-foreground text-background hover:opacity-90 disabled:opacity-40`}
          data-testid="payment-approve"
        >
          <Check className="h-3.5 w-3.5" />
          {amountOk ? t(`Add ${formatIQD(amount)}`, `ضيف ${formatIQD(amount)}`) : t("Add", "ضيف")}
        </button>
      </div>
    </div>
  );
}
