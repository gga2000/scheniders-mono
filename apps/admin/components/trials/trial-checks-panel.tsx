"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Check, ExternalLink, Loader2, MessageCircle, ShieldAlert, Undo2 } from "lucide-react";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { okOrLoadFailure } from "@/lib/load-failure";
import { toIntlIraqi } from "@/components/leads/lead-phone";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import {
  DECISION_LABEL,
  DECISION_LABEL_AR,
  storeStatusWord,
  TRIAL_CHECKS_KEY,
  matchLine,
  storeName,
  type TrialCheck,
  type TrialCheckDecisionInput,
  type TrialChecksResponse,
} from "@/lib/trial-checks";
import { isPausedTrial } from "@/lib/effective-status";
import { formatDayTime } from "@/lib/format";
import { keptRequestIds, requestKey, shopKey } from "@/lib/request-ids";
import { adminFetch } from "@/lib/admin-fetch";
import { useCan } from "@/hooks/use-admin-auth";
import { failureOf, sendJson } from "@/lib/send-json";

const GIVE_BACK_DAYS = [3, 7];

/** Which button was pressed; the reason and the request id are added on send. */
type DecisionAsk = { decision: "allow_trial"; days: number } | { decision: "end_trial" } | { decision: "checked" };

/** Where the flagged store's trial stands now. */
function trialState(check: TrialCheck, lang: ConsoleLang): string {
  const ar = lang === "ar";
  const day = (at: string) => formatDayTime(at, new Date(), lang);
  const store = check.store;
  if (!store) return ar ? "المتجر انمسح" : "Store deleted";
  // The decisions wait for the pause to lift: the database gives days and ends
  // only a trial that is not paused.
  if (isPausedTrial(store.status, store.restrictions)) {
    if (ar) return store.trial_ends_at ? `متوقف مؤقتاً، تجربة لحد ${day(store.trial_ends_at)}` : "متوقف مؤقتاً، تجربة";
    return store.trial_ends_at ? `Paused, trial until ${day(store.trial_ends_at)}` : "Paused, on trial";
  }
  if (store.status !== "trial") return ar ? `هسه ${storeStatusWord(store.status, "ar")}` : `Now ${storeStatusWord(store.status)}`;
  if (check.trial_withheld_at) {
    return ar ? `التجربة خلصت ${day(check.trial_withheld_at)}` : `Trial ended ${day(check.trial_withheld_at)}`;
  }
  if (store.trial_ends_at) return ar ? `تجربة لحد ${day(store.trial_ends_at)}` : `Trial until ${day(store.trial_ends_at)}`;
  return ar ? "تجربة" : "On trial";
}

function DecideActions({ check }: { check: TrialCheck }) {
  const t = useT();
  const [reason, setReason] = useState("");
  const reasonOk = isStaffReason(reason);
  const queryClient = useQueryClient();
  const onTrial = check.store?.status === "trial";
  // Giving a trial back gives trial days: super admins only (extend_trial).
  const canGiveDays = useCan()("extend_trial");
  // One id per ask, kept in this browser: a retry after a lost answer, a
  // double click or a reload gives the days once (round 21, structure new 7).
  // The decision the row showed goes too: if someone decided it since, the server refuses.
  const [requestIds] = useState(() => keptRequestIds("trial-check"));

  const mutation = useMutation({
    mutationFn: async (ask: DecisionAsk) => {
      const days = ask.decision === "allow_trial" ? [ask.days] : [];
      const input: TrialCheckDecisionInput = {
        ...ask,
        reason: reason.trim(),
        request_id: requestIds.idFor(requestKey(shopKey(check.tenant_id), ask.decision, ...days)),
        seen_decided_at: check.decided_at,
      };
      const answer = await sendJson(`/api/trial-checks/${check.tenant_id}`, input);
      if (!answer.ok) throw failureOf(answer.status, answer.data, t("Failed to save the decision", "القرار ما انحفظ"));
      return answer.data;
    },
    onSuccess: () => {
      requestIds.done();
      queryClient.invalidateQueries({ queryKey: TRIAL_CHECKS_KEY });
      queryClient.invalidateQueries({ queryKey: ["admin", "trials"] });
      setReason("");
    },
    // A refusal may mean the row changed (decided meanwhile): show what is there now.
    onError: () => queryClient.invalidateQueries({ queryKey: TRIAL_CHECKS_KEY }),
  });

  const busy = mutation.isPending || !reasonOk;
  const button =
    "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-foreground/5 hover:bg-foreground/10 text-xs font-semibold text-foreground/70 hover:text-foreground transition-all border border-[var(--card-border)] disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <div className="flex flex-col gap-1.5">
      <StaffReasonInput value={reason} onChange={setReason} placeholder={t("Why? (saved in the log)", "ليش؟ (ينحفظ بالسجل)")} />
      <div className="flex items-center gap-1.5 flex-wrap">
        {onTrial &&
          canGiveDays &&
          GIVE_BACK_DAYS.map((days) => (
            <button
              key={days}
              type="button"
              disabled={busy}
              onClick={() => mutation.mutate({ decision: "allow_trial", days })}
              className={button}
            >
              <Undo2 className="w-3.5 h-3.5" />
              {t(`Give back ${days} days`, `رجّعله ${days} أيام`)}
            </button>
          ))}
        {onTrial && !check.trial_withheld_at && (
          <button
            type="button"
            disabled={busy}
            onClick={() => mutation.mutate({ decision: "end_trial" })}
            className={button}
          >
            <Ban className="w-3.5 h-3.5" />
            {t("End trial", "خلّص التجربة")}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => mutation.mutate({ decision: "checked" })}
          className={button}
        >
          <Check className="w-3.5 h-3.5" />
          {t("Checked", "انشاف")}
        </button>
        {mutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin text-foreground/70" />}
      </div>
      {mutation.isError && <p className="text-xs text-[var(--ink-red)] font-medium">{mutation.error.message}</p>}
    </div>
  );
}

function CheckRow({ check }: { check: TrialCheck }) {
  const t = useT();
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const chip = ar ? "tracking-normal" : "uppercase tracking-wider";
  const phone = check.store?.contact_phone ? toIntlIraqi(check.store.contact_phone) : null;

  return (
    <div className="p-4 md:p-5 flex flex-col md:flex-row gap-4">
      <div className="md:w-1/4 min-w-0 space-y-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-bold ${chip} ${
              check.verdict === "no_trial" ? "bg-rose-600/15 text-[var(--ink-red)]" : "bg-amber-600/15 text-[var(--ink-amber)]"
            }`}
          >
            {check.verdict === "no_trial" ? t("No trial", "بلا تجربة") : t("Review", "راجعه")}
          </span>
          {check.needs_look && check.decided_at && (
            <span className={`px-2 py-0.5 rounded-full bg-foreground/10 text-foreground/70 text-xs font-bold ${chip}`}>
              {t("New match", "تطابق جديد")}
            </span>
          )}
        </div>
        <p dir="auto" className="font-semibold text-foreground truncate" title={storeName(check.store, lang)}>
          {storeName(check.store, lang)}
        </p>
        <p className="text-xs text-foreground/70">{trialState(check, lang)}</p>
        <div className="flex items-center gap-3">
          {check.store && (
            <Link
              href={`/merchants/${check.tenant_id}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-foreground/70 hover:text-foreground"
            >
              <ExternalLink className="w-3 h-3" />
              {t("Merchant page", "صفحة التاجر")}
            </Link>
          )}
          {phone && (
            <a
              href={`https://wa.me/${phone}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-foreground/70 hover:text-foreground"
            >
              <MessageCircle className="w-3 h-3" />
              {t("WhatsApp", "واتساب")}
            </a>
          )}
        </div>
      </div>

      <div className="md:flex-1 min-w-0 space-y-1">
        {check.matches.map((match) => (
          <p
            key={`${match.source}:${match.tenant_id}`}
            dir="auto"
            className="text-xs text-foreground/80"
          >
            {match.store ? (
              <Link href={`/merchants/${match.store.id}`} className="hover:underline">
                {matchLine(match, lang)}
              </Link>
            ) : (
              matchLine(match, lang)
            )}
          </p>
        ))}
        {check.staff_decision && check.decided_at && (
          <p className="text-xs text-foreground/70 pt-1">
            {(ar ? DECISION_LABEL_AR : DECISION_LABEL)[check.staff_decision]}
            {check.decided_by_email ? ` ${t("by", "من")} ${check.decided_by_email}` : ""}
            {t(",", "،")} {formatDayTime(check.decided_at, new Date(), lang)}
            {check.staff_reason ? `: ${check.staff_reason}` : ""}
          </p>
        )}
      </div>

      <div className="md:w-1/3">{check.store && <DecideActions check={check} />}</div>
    </div>
  );
}

/**
 * Stores that matched an earlier store that is not paying (Fermi B5, one free
 * trial per merchant). Open rows first; staff give the trial back, end it, or
 * mark it checked, each with a reason in the log. The merchant never sees why.
 */
export function TrialChecksPanel() {
  const t = useT();
  const pageRead = useQuery<TrialChecksResponse>({
    queryKey: TRIAL_CHECKS_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/trial-checks"), "the trial checks");
      return res.json();
    },
    staleTime: 30_000,
  });
  const { data, isLoading, isError, error, refetch, isFetching } = pageRead;

  // A side card on the Trials page: its failure stays in the card, so the
  // trial list and "Ends today" below it, which did load, stay in view.
  if (isError && !data) {
    return (
      <section className="pastel-card">
        <LoadError compact what={t("the one-trial checks", "فحوصات التجربة الوحدة")} shows="list" error={error} onRetry={() => refetch()} retrying={isFetching} />
      </section>
    );
  }
  // Kept from an earlier read, even an empty one: staff are told it may be
  // out of date, since a store may have been flagged since.
  if (isLoading || !data || (data.checks.length === 0 && !isError)) return null;

  const { summary } = data;
  return (
    <section className="pastel-card">
      <div className="p-4 md:p-5 border-b border-[var(--card-border)]">
        <h2 className="text-base font-bold text-foreground flex items-center gap-2">
          <ShieldAlert className="w-5 h-5" />
          {t("One trial per merchant", "تجربة وحدة لكل تاجر")}
        </h2>
        <p className="text-xs text-foreground-muted mt-1">
          {data.checks.length === 0
            ? t("No store flagged.", "ماكو متجر متعلّم.")
            : summary.needs_look === 0
              ? t("Nothing new. Every flagged store has a decision.", "ماكو شي جديد. كل متجر متعلّم إله قرار.")
              : t(
                  `${summary.needs_look} to look at: ${summary.no_trial} no trial, ${summary.review} to review`,
                  `${summary.needs_look} لازم تنشاف: ${summary.no_trial} بلا تجربة، ${summary.review} للمراجعة`,
                )}
        </p>
        <StaleLine read={pageRead} what={t("the one-trial checks", "فحوصات التجربة الوحدة")} kept="list" className="mt-2" />
      </div>
      <div className="divide-y divide-[var(--card-border)]">
        {data.checks.map((check) => (
          <CheckRow key={check.tenant_id} check={check} />
        ))}
      </div>
    </section>
  );
}
