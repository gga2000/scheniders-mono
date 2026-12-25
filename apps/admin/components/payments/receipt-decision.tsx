"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { formatCount, formatIQD } from "@/lib/format";
import { DARK_FILL, DEAD_BUTTON } from "@/components/shared/kit";
import { MoneyBox } from "@/components/shared/money-box";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { isStaffReason } from "@/lib/billing-lock-tools";
import type { TransferNumber } from "@/hooks/use-transfer-number";
import { failureOf, sendJson } from "@/lib/send-json";
import { RECEIPT_BUTTON, RECEIPT_PLAIN, ReceiptConfirm } from "@/components/payments/receipt-confirm";
import { ReceiptGone } from "@/components/payments/receipt-gone";
import { ReceiptRepeatPanel } from "@/components/payments/receipt-repeat-panel";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { typedAmount } from "@/lib/read-amount";
import type { ReceiptRead } from "@/lib/receipt-reads";
import { cn } from "@/lib/utils";
import {
  METHOD_NAME,
  REJECT_REASON_MAX,
  REPEAT_REFUSAL_AR,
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
    super("This receipt was already added.");
  }
}

interface ReceiptDecisionProps {
  row: TopupQueueItem;
  /** What its number box holds: a number typed and not saved is saved, so checked, before money is added. */
  transfer: TransferNumber;
  /** Where the reader is with the photo, null while it is off. */
  photo: ReceiptRead["state"] | null;
  canDecide: boolean;
  canAddMore: boolean;
  /** The page's live tick. */
  now: number;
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

const BACK = cn(RECEIPT_BUTTON, RECEIPT_PLAIN);
const DARK = cn(RECEIPT_BUTTON, DARK_FILL, DEAD_BUTTON);

/**
 * One question about the bank app, and its two answers: add what arrived, or
 * refuse with a reason the shop reads. A receipt used before has its transfer
 * in the app too (the one already added), so it asks for a second one.
 * `canAddMore`: the login may top up wallets (super admins). Without it,
 * staff may credit up to the shop's own figure; the database refuses more.
 * The same logins alone may add a receipt that was already credited, with a
 * reason (the database checks admin_users too); for everyone else refusing it
 * is the one button.
 */
export function ReceiptDecision({ row, transfer, photo, canDecide, canAddMore, now, shown, resting, gone, onDecided, onLeave }: ReceiptDecisionProps) {
  const t = useT();
  const lang = useConsoleLang();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState(formatCount(row.amount_iqd));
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
    return <ReceiptGone onLeave={onLeave} />;
  }

  const amount = typedAmount(typed) ?? 0;
  const amountOk = amount >= TOPUP_MIN_IQD && amount <= TOPUP_MAX_IQD;
  // The rule line under the box counts letters; so does the button (round 21, UX new 7).
  const reasonOk = isStaffReason(reason) && reason.trim().length <= REJECT_REASON_MAX;
  const differs = amountOk && amount !== row.amount_iqd;
  const overAsked = amountOk && amount > row.amount_iqd && !canAddMore;
  // What the list knows stands above the photo's facts already; what only the database found, when staff pressed Add, is said here.
  const known = creditedRepeatsOf(row).length > 0;
  const repeated = known || foundByServer !== null;
  // Used before, and this login may not add it again. Found while the last question is open, too: that closes.
  const refuseOnly = repeated && !canAddMore;

  if (confirming === "refuse" || (confirming === "approve" && !refuseOnly)) {
    return (
      <ReceiptConfirm
        decision={confirming === "approve" ? { approve: true, amount } : { approve: false, reason: reason.trim() }}
        shop={shop}
        repeated={repeated}
        why={overrideReason}
        onWhy={setOverrideReason}
        noNumber={transfer.number.trim() === ""}
        saving={decide.isPending}
        error={decide.error?.message ?? null}
        onBack={() => setConfirming(null)}
        onYes={(decision) => decide.mutate(decision)}
      />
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
            className={cn(RECEIPT_BUTTON, "flex-1 bg-rose-700 text-white hover:bg-rose-800", DEAD_BUTTON)}
          >
            <X className="h-4 w-4" />
            {t("Refuse", "ارفض")}
          </button>
        </div>
      </div>
    );
  }

  const box = `amount-${row.id}`;
  const app = METHOD_NAME[row.method];
  const refuse = () => {
    if (repeated && reason === "") setReason(REPEAT_REFUSAL_AR);
    setRefusing(true);
  };
  const found = foundByServer && !known && <ReceiptRepeatPanel repeats={foundByServer.repeats} canOverride={canAddMore} now={now} />;

  if (refuseOnly) {
    return (
      <div className="space-y-2.5">
        {found}
        <button type="button" disabled={resting} aria-busy={resting} onClick={refuse} className={cn(DARK, "w-full")}>
          <X className="h-4 w-4" />
          {t("Refuse the receipt", "ارفض الوصل")}
        </button>
      </div>
    );
  }

  // Nothing read and nothing typed: the number is on its way, and it is what tells a transfer used before. Typing it lifts the wait.
  const reading = photo === "reading" && transfer.number.trim() === "";
  const canAdd = amountOk && !overAsked && !reading;
  const busy = resting || transfer.saving;
  const add = () => {
    const ask = () => setConfirming("approve");
    if (transfer.unsaved) transfer.save(ask);
    else ask();
  };
  const addWords = () => {
    if (reading) return t("Wait, or type the number", "استنى القراية أو اكتب الرقم");
    if (!amountOk) return t("Yes, add it", "إي، ضيفه");
    return repeated ? t("Yes, add it with a reason", "إي، ضيفه مع سبب") : t(`Yes, add ${formatIQD(amount)}`, `إي، ضيف ${formatIQD(amount)}`);
  };

  return (
    <div className="space-y-2.5">
      {found}
      {/* Five green checks say the photo is right, not that the money came. */}
      <p className="name-dir text-sm font-semibold text-foreground" data-testid="payment-question">
        {repeated
          ? t(
              `Open ${app}. Is there a second transfer for the same amount, besides the one already added?`,
              `افتح ${app}. اكو تحويل ثاني بنفس المبلغ، غير اللي انضاف من قبل؟`,
            )
          : t(`Open ${app}. Is this transfer there, with the same amount?`, `افتح ${app}. التحويل موجود بيه، وبنفس المبلغ؟`)}
      </p>
      <label className="block text-xs font-semibold text-foreground/70" htmlFor={box}>
        {t("Amount that arrived", "المبلغ اللي وصل")}
      </label>
      <MoneyBox id={box} value={typed} onChange={setTyped} wrong={!amountOk || overAsked} maxLength={14} />
      {overAsked ? (
        <p className="text-xs text-[var(--ink-red)]">
          {t(
            `The shop said ${formatIQD(row.amount_iqd)}. More than that needs a super admin.`,
            `المتجر كال ${formatIQD(row.amount_iqd)}. أكثر من هذا يحتاج سوبر أدمن.`,
          )}
        </p>
      ) : (
        differs && (
          <p className="text-xs text-[var(--ink-amber)]">
            {t(
              `The shop said ${formatIQD(row.amount_iqd)}. The shop will see what you add.`,
              `المتجر كال ${formatIQD(row.amount_iqd)}. المتجر راح يشوف شكد تضيف.`,
            )}
          </p>
        )
      )}
      {!amountOk && <p className="text-xs text-[var(--ink-red)]">{t("Between 1,000 and 10,000,000 IQD.", "بين 1,000 و 10,000,000 IQD.")}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={resting}
          aria-busy={resting}
          onClick={refuse}
          className={repeated ? cn(DARK, "flex-1") : cn(RECEIPT_BUTTON, "border border-[var(--card-border)] text-[var(--ink-red)] hover:bg-red-500/10")}
        >
          <X className="h-4 w-4 shrink-0" />
          {t("No, refuse it", "لا، ارفضه")}
        </button>
        <button
          type="button"
          disabled={busy || !canAdd}
          aria-busy={busy && canAdd}
          onClick={add}
          className={cn(repeated ? BACK : DARK, "flex-1")}
          data-testid="payment-approve"
        >
          {transfer.saving ? <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" /> : !reading && <Check className="h-4 w-4 shrink-0" />}
          {addWords()}
        </button>
      </div>
    </div>
  );
}
