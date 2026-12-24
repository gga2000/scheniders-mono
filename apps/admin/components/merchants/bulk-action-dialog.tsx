"use client";

import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PLAN_LABELS, PLAN_TIERS, type PlanTier } from "@/types/admin";
import { X, Loader2, AlertTriangle, CheckCircle } from "lucide-react";
import { keptRequestIds, requestKey, shopsKey } from "@/lib/request-ids";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { isBulkFailureList, notDoneLines, tooManyShops, type BulkFailure } from "@/lib/bulk-not-done";
import { toast } from "sonner";
import { daysAr, formatCount, formatIQD } from "@/lib/format";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { ANSWER_LOST_SHOPS, AnswerLost } from "@/lib/answer-lost";
import { failureOf, sendJson } from "@/lib/send-json";
import { PanelFields, useStillDrawn, WillHappen } from "./detail/action-ui";
import { AssignOwnerPicker } from "./assign-owner-picker";
import { bulkTopupAmountSchema, STAFF_TOPUP_MIN_IQD, TOPUP_MAX_IQD } from "@/lib/topup-queue";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface BulkActionDialogProps {
  action: string | null; // null = closed
  selectedCount: number;
  selectedIds: string[];
  /** The plan of each picked shop the page has loaded, so Change Plan can say which already have it. */
  planOf?: ReadonlyMap<string, string>;
  onClose: () => void;
  onSuccess: () => void;
}

/**
 * What the server did, per shop. `failed` is empty when everything went
 * through; `repeats` counts wallets that already had this top-up (its request
 * id was seen), so they were not credited again.
 */
type BulkOutcome = { done: number; failed: BulkFailure[]; repeats: number };

/**
 * A picked plan, amount or day count. Theme colours, so it shows in dark too:
 * a fixed near-black border was darker than the unpicked ones there (round 22).
 */
const PICKED = "border-foreground bg-foreground/5 text-foreground";

const shops = (n: number) => (n === 1 ? "1 shop" : `${n} shops`);

/** An Iraqi count: "متجر واحد"، "متجرين"، "3 متاجر"، "11 متجر". */
function countAr(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  return n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
}
const shopsAr = (n: number) => countAr(n, "متجر واحد", "متجرين", "متاجر", "متجر");
const walletsAr = (n: number) => countAr(n, "محفظة وحدة", "محفظتين", "محافظ", "محفظة");
const trialsAr = (n: number) => countAr(n, "تجربة وحدة", "تجربتين", "تجارب", "تجربة");

/** Before the press: how many picked shops move, and that the ones already on the plan stay as they are. */
export function planMoveWords(count: number, alreadyOn: number, label: string, lang: ConsoleLang = "en"): string {
  if (lang === "ar") {
    if (alreadyOn >= count) return `كل المتاجر المحددة على ${label} من قبل، فما يتغير شي.`;
    const stayAr = alreadyOn === 0 ? "" : ` ${shopsAr(alreadyOn)} على ${label} من قبل ويبقى مثل ما هو.`;
    return `${shopsAr(count - alreadyOn)} ينتقل لـ ${label} هسه.${stayAr} ما ينخصم شي وما يرجع شي.`;
  }
  const unchanged = " Nothing is charged and nothing is refunded.";
  if (alreadyOn >= count) return `Every picked shop is on ${label} already, so nothing changes.`;
  const moving = count - alreadyOn;
  const stay =
    alreadyOn === 0
      ? ""
      : ` ${alreadyOn === 1 ? "1 is" : `${alreadyOn} are`} on ${label} already and ${alreadyOn === 1 ? "stays as it is" : "stay as they are"}.`;
  return `${moving === 1 ? "1 shop moves" : `${moving} shops move`} to ${label} now.${stay}${unchanged}`;
}

/**
 * After a bulk step that went through for every shop: what it did, said in a
 * toast, as the leads bulk bar does (round 20: a success closed in silence).
 */
export function bulkDoneWords(
  action: string,
  outcome: BulkOutcome,
  params: Record<string, unknown> | undefined,
  lang: ConsoleLang = "en",
): string {
  const n = outcome.done;
  if (lang === "ar") return bulkDoneWordsAr(action, outcome, params);
  switch (action) {
    case "change-plan": {
      const tier = PLAN_TIERS.find((t) => t === params?.plan);
      const label = tier ? PLAN_LABELS[tier] : "the new plan";
      return `${shops(n)} ${n === 1 ? "is" : "are"} on ${label} now.`;
    }
    case "extend-trial":
      return `${n === 1 ? "1 trial" : `${n} trials`} got ${Number(params?.days)} more days.`;
    case "top-up": {
      const amount = formatIQD(Number(params?.amount_iqd));
      const credited = n - outcome.repeats;
      if (credited === 0) return `Every wallet had ${amount} already, so nothing was added again.`;
      const again =
        outcome.repeats === 0
          ? ""
          : ` ${outcome.repeats === 1 ? "1 had it already and was" : `${outcome.repeats} had it already and were`} not credited again.`;
      return `${amount} added to ${credited === 1 ? "1 wallet" : `${credited} wallets`}.${again}`;
    }
    case "suspend":
      return `${shops(n)} put on hold.`;
    case "reactivate":
      return `${shops(n)} reactivated.`;
    default:
      return `Done for ${shops(n)}.`;
  }
}

/** bulkDoneWords in Arabic: each sentence written whole, not in English word order. */
function bulkDoneWordsAr(action: string, outcome: BulkOutcome, params: Record<string, unknown> | undefined): string {
  const n = outcome.done;
  switch (action) {
    case "change-plan": {
      const tier = PLAN_TIERS.find((t) => t === params?.plan);
      const label = tier ? PLAN_LABELS[tier] : "الباقة الجديدة";
      return `هسه ${shopsAr(n)} على ${label}.`;
    }
    case "extend-trial":
      return `انضاف ${daysAr(Number(params?.days))} لـ ${trialsAr(n)}.`;
    case "top-up": {
      const amount = formatIQD(Number(params?.amount_iqd));
      const credited = n - outcome.repeats;
      if (credited === 0) return `كل المحافظ بيها ${amount} من قبل، فما انضاف شي مرة ثانية.`;
      const again =
        outcome.repeats === 0 ? "" : ` ${walletsAr(outcome.repeats)} كان بيها المبلغ من قبل وما انضافلها مرة ثانية.`;
      return `انضاف ${amount} لـ ${walletsAr(credited)}.${again}`;
    }
    case "suspend":
      return `انوقف ${shopsAr(n)}.`;
    case "reactivate":
      return `انفعّل ${shopsAr(n)} من جديد.`;
    default:
      return `انعملت لـ ${shopsAr(n)}.`;
  }
}

/** How many shops the server says it did, and how many top-ups it had seen before. */
function doneFrom(body: Record<string, unknown>, sent: number): Pick<BulkOutcome, "done" | "repeats"> {
  const succeeded = Array.isArray(body.succeeded) ? body.succeeded : null;
  const repeats = (succeeded ?? []).filter(
    (s: unknown) => typeof s === "object" && s !== null && "duplicate" in s && s.duplicate === true,
  ).length;
  return { done: succeeded ? succeeded.length : sent, repeats };
}

const PLAN_OPTIONS = PLAN_TIERS.map((value) => ({ value, label: PLAN_LABELS[value] }));

const DAY_PRESETS = [3, 7, 14, 30];
const TOPUP_PRESETS = [5_000, 10_000, 25_000, 50_000];

const ACTION_TITLES: Record<string, { en: string; ar: string }> = {
  "change-plan": { en: "Change plan", ar: "غيّر الباقة" },
  suspend: { en: "Put Merchants on Hold", ar: "وقّف المتاجر" },
  reactivate: { en: "Reactivate Merchants", ar: "رجّع تفعيل المتاجر" },
  "extend-trial": { en: "Extend trial", ar: "مدّد التجربة" },
  "top-up": { en: "Top up wallets", ar: "اشحن المحافظ" },
};

// Map the UI action keys (kebab-case) to the API action values (snake_case)
function toApiAction(action: string): string {
  const map: Record<string, string> = {
    "change-plan": "change_plan",
    suspend: "suspend",
    reactivate: "reactivate",
    "extend-trial": "extend_trial",
    "top-up": "top_up",
  };
  return map[action] ?? action;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function BulkActionDialog({
  action,
  selectedCount,
  selectedIds,
  planOf,
  onClose,
  onSuccess,
}: BulkActionDialogProps) {
  const queryClient = useQueryClient();
  const t = useT();
  const lang = useConsoleLang();

  // Local form state
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>("starter");
  const [planReason, setPlanReason] = useState("");
  const [extensionDays, setExtensionDays] = useState<number>(7);
  const [extensionReason, setExtensionReason] = useState("");
  const [topUpAmount, setTopUpAmount] = useState<number>(10_000);
  const [topUpCustom, setTopUpCustom] = useState("");
  const [topUpDescription, setTopUpDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Set when the server did the action for some shops and not for others.
  const [partial, setPartial] = useState<BulkOutcome | null>(null);
  const [requestIds] = useState(() => keptRequestIds("bulk"));
  const stillDrawn = useStillDrawn();
  const titleWords = action ? ACTION_TITLES[action] : undefined;
  const title = action ? (titleWords ? t(titleWords.en, titleWords.ar) : action) : "";

  // Reset form state when switching actions
  useEffect(() => {
    setSelectedPlan("starter");
    setPlanReason("");
    setExtensionDays(7);
    setExtensionReason("");
    setTopUpAmount(10_000);
    setTopUpCustom("");
    setTopUpDescription("");
    setError(null);
    setPartial(null);
  }, [action]);

  const mutation = useMutation({
    mutationFn: async (payload: {
      action: string;
      tenant_ids: string[];
      params?: Record<string, unknown>;
    }) => {
      // A dropped connection, or a gateway's 5xx with no words, throws
      // AnswerLost: the step may have been done for every shop (round 21).
      const answer = await sendJson("/api/bulk", payload);
      const body =
        typeof answer.data === "object" && answer.data !== null ? (answer.data as Record<string, unknown>) : {};
      if (!answer.ok) {
        // Done for some shops, not for others: report it, do not offer a blind retry.
        if (Array.isArray(body.succeeded) && isBulkFailureList(body.failed)) {
          return { ...doneFrom(body, payload.tenant_ids.length), failed: body.failed } satisfies BulkOutcome;
        }
        throw failureOf(answer.status, answer.data, t("Failed to execute bulk action", "ما كدرنا ننفذ العملية. جرّب مرة ثانية"));
      }
      return { ...doneFrom(body, payload.tenant_ids.length), failed: [] } satisfies BulkOutcome;
    },
    onSuccess: (outcome, payload) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "merchants"] });
      if (outcome.failed.length > 0) {
        // Staff left Merchants during the write: say it where they are now, and
        // drop the picked shops as Close does, so the next step does not pick
        // up the shops already done (round 22).
        if (!stillDrawn()) {
          const total = outcome.done + outcome.failed.length;
          toast.error(
            t(
              `${title}: done for ${outcome.done} of ${total} ${total === 1 ? "merchant" : "merchants"}.`,
              `${title}: انعملت لـ ${outcome.done} من ${shopsAr(total)}.`,
            ),
            { description: notDoneLines(outcome.failed, lang).join(" ") },
          );
          onSuccess();
        }
        setPartial(outcome);
        return;
      }
      requestIds.done();
      toast.success(bulkDoneWords(action ?? "", outcome, payload.params, lang));
      onSuccess();
      onClose();
    },
    onError: (err: Error) => {
      // A lost answer may hide a step that was done: read the list again, and
      // never call it "not done" (round 21).
      const lost = err instanceof AnswerLost;
      if (lost) queryClient.invalidateQueries({ queryKey: ["admin", "merchants"] });
      if (!stillDrawn()) toast.error(lost ? `${title}: ${ANSWER_LOST_SHOPS}` : t(`${title} was not done. ${err.message}`, `${title}: ما انعملت. ${err.message}`));
      setError(lost ? ANSWER_LOST_SHOPS : err.message);
    },
  });

  if (!action) return null;
  // Assign owner is one press in a small list above the bar, not a form.
  if (action === "assign-owner") {
    return <AssignOwnerPicker selectedIds={selectedIds} onClose={onClose} onSuccess={onSuccess} />;
  }

  // Steps that change what shops pay or get wait for a reason; Confirm stays
  // grey until it has one, as every shop page form's button does (round 20).
  const reason =
    action === "change-plan"
      ? planReason
      : action === "extend-trial"
        ? extensionReason
        : action === "top-up"
          ? topUpDescription
          : null;
  const waitsForReason = reason !== null && !isStaffReason(reason);
  // A top-up waits for an amount the server takes, as it waits for a reason:
  // Confirm used to be ready at 500 IQD and then refuse it (round 21, UX new 4).
  const topUpValue = topUpCustom ? Number(topUpCustom) : topUpAmount;
  const topUpOk = bulkTopupAmountSchema.safeParse(topUpValue).success;
  const waitsForAmount = action === "top-up" && !topUpOk;
  // No shops left picked (the page cleared them): nothing to confirm.
  const noShops = selectedIds.length === 0;
  const alreadyOn = selectedIds.filter((id) => planOf?.get(id) === selectedPlan).length;

  function close() {
    // The action already ran for some shops: drop the selection so the same
    // shops are not picked up again by the next action.
    if (partial) onSuccess();
    onClose();
  }

  function handleConfirm() {
    if (selectedIds.length === 0) return;
    setError(null);
    const tooMany = tooManyShops(selectedIds.length, lang);
    if (tooMany) {
      setError(tooMany);
      return;
    }

    const apiAction = toApiAction(action!);
    let params: Record<string, unknown> | undefined;

    switch (action) {
      case "change-plan":
        params = { plan: selectedPlan, reason: planReason.trim() };
        break;
      case "extend-trial":
        params = {
          days: extensionDays,
          reason: extensionReason.trim(),
          // The same days for the same shops again (a retry, the reason typed
          // anew) reuse the id, so no shop is extended twice.
          request_id: requestIds.idFor(requestKey("extend", extensionDays, shopsKey([...selectedIds]))),
        };
        break;
      case "top-up": {
        // Confirm waits for an amount the server takes; this only guards a stray press.
        if (!topUpOk) return;
        const amount = topUpValue;
        const description = topUpDescription.trim();
        params = {
          amount_iqd: amount,
          description,
          // The same amount for the same shops again (a retry, the note typed
          // anew) reuses the id, so a wallet already credited is not credited twice.
          request_id: requestIds.idFor(requestKey("top-up", amount, shopsKey([...selectedIds]))),
        };
        break;
      }
      default:
        // suspend / reactivate don't need params
        break;
    }

    mutation.mutate({
      action: apiAction,
      tenant_ids: selectedIds,
      params,
    });
  }

  /** The last button names the step, as the shop window's does. */
  function confirmWords(): string {
    const many = selectedCount === 1 ? "" : "s";
    const n = formatCount(selectedCount);
    switch (action) {
      case "change-plan":
        return t(`Move ${n} shop${many} to ${PLAN_LABELS[selectedPlan]}`, `انقل ${shopsAr(selectedCount)} لـ ${PLAN_LABELS[selectedPlan]}`);
      case "top-up":
        return topUpOk
          ? t(`Add ${formatIQD(topUpValue)} to ${n} wallet${many}`, `ضيف ${formatIQD(topUpValue)} لـ ${shopsAr(selectedCount)}`)
          : t("Add money", "ضيف رصيد");
      case "extend-trial":
        return t(`Give ${n} trial${many} ${extensionDays} days`, `انطي ${shopsAr(selectedCount)} ${daysAr(extensionDays)}`);
      case "suspend":
        return t(`Put ${n} shop${many} on hold`, `وقّف ${shopsAr(selectedCount)}`);
      default:
        return t("Confirm", "أكّد");
    }
  }

  return (
    <div
      className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !mutation.isPending) close();
      }}
    >
      <div className="bg-[var(--card-bg)] rounded-2xl shadow-2xl border border-[var(--card-border)] p-6 w-full max-w-md">
        {/* Header */}
        <div className="flex items-start justify-between mb-5">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {title}
            </h2>
            <p className="text-sm text-foreground/70 mt-0.5">
              {t(`${selectedCount} selected merchant${selectedCount !== 1 ? "s" : ""}`, `المحدد: ${shopsAr(selectedCount)}`)}
            </p>
          </div>
          {/* While the write runs, every way out waits, so its answer is seen. */}
          <button
            onClick={close}
            disabled={mutation.isPending}
            aria-label={t("Close", "سدّ")}
            className="p-1.5 rounded-lg text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content: the choices wait while the step is written, so the sentence names what is sent (round 21, UX new 4). */}
        <PanelFields busy={mutation.isPending}>
          <div className="mb-6">
            {/* ---- Change Plan ---- */}
            {action === "change-plan" && (
              <div className="space-y-3">
                <label className="block text-sm font-semibold text-foreground/70">
                  {t("New plan", "الباقة الجديدة")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PLAN_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setSelectedPlan(opt.value)}
                      aria-pressed={selectedPlan === opt.value}
                      className={`px-4 py-3 rounded-xl border cursor-pointer transition-all text-sm font-semibold text-left ${
                        selectedPlan === opt.value
                          ? PICKED
                          : "border-[var(--card-border)] text-foreground/70 hover:border-foreground/30"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <label className="block text-sm font-semibold text-foreground/70">
                  {t("Reason", "السبب")}
                </label>
                <StaffReasonInput
                  value={planReason}
                  onChange={setPlanReason}
                  placeholder={t("Why? (each shop's timeline shows it)", "ليش؟ (يطلع بسجل كل متجر)")}
                />
                <WillHappen>
                  {planMoveWords(selectedCount, alreadyOn, PLAN_LABELS[selectedPlan], lang)}
                  {selectedPlan !== "internal" &&
                    alreadyOn < selectedCount &&
                    ` ${t("The new plan's price starts with the next charge.", "سعر الباقة الجديدة يبدي من السحب الجاي.")}`}
                </WillHappen>
              </div>
            )}

            {/* ---- Top Up ---- */}
            {action === "top-up" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-foreground/70">
                    {t("Amount (IQD)", "المبلغ (IQD)")}
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {TOPUP_PRESETS.map((amt) => (
                      <button
                        key={amt}
                        onClick={() => { setTopUpAmount(amt); setTopUpCustom(""); }}
                        aria-pressed={!topUpCustom && topUpAmount === amt}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                          !topUpCustom && topUpAmount === amt
                            ? PICKED
                            : "border-[var(--card-border)] bg-foreground/5 text-foreground/70 hover:bg-foreground/10 hover:text-foreground"
                        }`}
                      >
                        {new Intl.NumberFormat("en-IQ").format(amt)}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="name-dir text-xs text-foreground/70">{t("Custom:", "مبلغ ثاني:")}</span>
                    <input
                      type="number"
                      value={topUpCustom}
                      onChange={(e) => setTopUpCustom(e.target.value)}
                      placeholder={t("e.g. 100,000", "مثلاً 100,000")}
                      min={STAFF_TOPUP_MIN_IQD}
                      max={TOPUP_MAX_IQD}
                      className="flex-1 px-3 py-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-sm text-foreground placeholder:text-foreground/30 focus:outline-none focus:ring-2 focus:ring-[#1E1E1E]/20 transition-all"
                    />
                    <span className="text-xs text-foreground/70">IQD</span>
                  </div>
                  {topUpCustom && !topUpOk && (
                    <p className="text-[13px] text-[var(--ink-red)]">
                      {t(
                        `A whole number from ${formatIQD(STAFF_TOPUP_MIN_IQD)} to ${formatIQD(TOPUP_MAX_IQD)}.`,
                        `رقم صحيح من ${formatIQD(STAFF_TOPUP_MIN_IQD)} لـ ${formatIQD(TOPUP_MAX_IQD)}.`,
                      )}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-foreground/70">
                    {t("Reason", "السبب")} <span className="font-normal text-foreground/70">{t("(saved in the log)", "(ينحفظ بالسجل)")}</span>
                  </label>
                  <StaffReasonInput
                    value={topUpDescription}
                    onChange={setTopUpDescription}
                    placeholder={t("e.g. Monthly credit bonus", "مثلاً مكافأة الشهر")}
                  />
                </div>
                <div className="name-dir px-3 py-2 rounded-xl bg-green-50 dark:bg-green-400/10 border border-green-200 dark:border-green-400/20 text-xs text-green-700 dark:text-green-400">
                  {t("Total:", "المجموع:")} <strong>{new Intl.NumberFormat("en-IQ").format((Number.isFinite(topUpValue) ? topUpValue : 0) * selectedCount)} IQD</strong>{" "}
                  {t(`across ${selectedCount} merchant${selectedCount !== 1 ? "s" : ""}`, `على ${shopsAr(selectedCount)}`)}
                </div>
              </div>
            )}

            {/* ---- Suspend ---- */}
            {action === "suspend" && (
              <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-red-800">
                    {t("Warning: On hold", "انتبه: إيقاف")}
                  </p>
                  <p className="text-sm text-red-700 mt-1">
                    {t(
                      `This will put ${selectedCount} merchant${selectedCount !== 1 ? "s" : ""} on hold. They will lose access to their dashboard.`,
                      `راح يتوقف ${shopsAr(selectedCount)}. ما راح يكدرون يفتحون لوحة التحكم مالتهم.`,
                    )}
                  </p>
                </div>
              </div>
            )}

            {/* ---- Reactivate ---- */}
            {action === "reactivate" && (
              <div className="px-4 py-3 rounded-xl bg-green-50 border border-green-200 flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-green-800">
                    {t("Reactivation", "رجعة التفعيل")}
                  </p>
                  <p className="text-sm text-green-700 mt-1">
                    {t(
                      `This will reactivate ${selectedCount} merchant${selectedCount !== 1 ? "s" : ""}.`,
                      `راح يرجع ${shopsAr(selectedCount)} فعّال.`,
                    )}
                  </p>
                </div>
              </div>
            )}

            {/* ---- Extend Trial ---- */}
            {action === "extend-trial" && (
              <div className="space-y-3">
                <label className="block text-sm font-semibold text-foreground/70">
                  {t("Extension days", "أيام التمديد")}
                </label>
                <div className="flex items-center gap-2">
                  {DAY_PRESETS.map((d) => (
                    <button
                      key={d}
                      onClick={() => setExtensionDays(d)}
                      aria-pressed={extensionDays === d}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border ${
                        extensionDays === d
                          ? PICKED
                          : "border-[var(--card-border)] bg-foreground/5 text-foreground/70 hover:bg-foreground/10 hover:text-foreground"
                      }`}
                    >
                      {t(`+${d} days`, `+${daysAr(d)}`)}
                    </button>
                  ))}
                </div>
                <label className="block text-sm font-semibold text-foreground/70">
                  {t("Reason", "السبب")}
                </label>
                <StaffReasonInput
                  value={extensionReason}
                  onChange={setExtensionReason}
                  placeholder={t("Why? (saved in each store's log)", "ليش؟ (ينحفظ بسجل كل متجر)")}
                />
              </div>
            )}

          </div>
        </PanelFields>

        {/* Partly done: say what happened, per reason */}
        {partial && (
          <div className="mb-4 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-1.5">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {t(
                `Done for ${partial.done} of ${partial.done + partial.failed.length} ${partial.done + partial.failed.length === 1 ? "merchant" : "merchants"}`,
                `انعملت لـ ${partial.done} من ${shopsAr(partial.done + partial.failed.length)}`,
              )}
            </p>
            <ul className="list-disc pl-5 space-y-0.5">
              {notDoneLines(partial.failed, lang).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-3">
          <button
            onClick={close}
            disabled={mutation.isPending}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-foreground/70 hover:text-foreground border border-[var(--card-border)] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {partial ? t("Close", "سدّ") : t("Cancel", "إلغاء")}
          </button>
          {/* After a partial result there is nothing left to confirm: a second
              press would run the action again for the shops already done. */}
          {!partial && (
            <button
              onClick={handleConfirm}
              disabled={mutation.isPending || waitsForReason || waitsForAmount || noShops}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#1E1E1E] text-white hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {mutation.isPending && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              {confirmWords()}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
