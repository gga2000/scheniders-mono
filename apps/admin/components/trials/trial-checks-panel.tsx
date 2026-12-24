"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Check, ChevronDown, ExternalLink, Loader2, MessageCircle, ShieldAlert, Undo2 } from "lucide-react";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { okOrLoadFailure } from "@/lib/load-failure";
import { toIntlIraqi } from "@/components/leads/lead-phone";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { ShopNameLink } from "@/components/shared/shop-name-link";
import { TONE, ToneChip } from "@/components/shared/kit";
import { StaleLine } from "@/components/shared/stale-line";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import {
  DECISION_LABEL,
  DECISION_LABEL_AR,
  storeStatusWord,
  TRIAL_CHECKS_KEY,
  matchLine,
  matchParts,
  storeName,
  type TrialCheck,
  type TrialCheckDecisionInput,
  type TrialChecksResponse,
} from "@/lib/trial-checks";
import { isPausedTrial } from "@/lib/effective-status";
import { formatDayTime } from "@/lib/format";
import { keptRequestIds, requestKey, shopKey } from "@/lib/request-ids";
import { adminFetch } from "@/lib/admin-fetch";
import { cn } from "@/lib/utils";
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

function DecideActions({ check, onDone }: { check: TrialCheck; onDone?: () => void }) {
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
      onDone?.();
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
  // A decided check shows its decision; the buttons come back only when staff ask to change it.
  const [changing, setChanging] = useState(false);
  const phone = check.store?.contact_phone ? toIntlIraqi(check.store.contact_phone) : null;

  return (
    <div className="p-4 md:p-5 flex flex-col md:flex-row gap-4">
      <div className="md:w-1/4 min-w-0 space-y-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          {!check.needs_look ? (
            <ToneChip tone="grey">{t("Decided", "انحسم")}</ToneChip>
          ) : check.verdict === "no_trial" ? (
            <ToneChip tone="red">{t("No trial", "بلا تجربة")}</ToneChip>
          ) : (
            <ToneChip tone="amber">{t("Review", "راجعه")}</ToneChip>
          )}
          {check.needs_look && check.decided_at && <ToneChip tone="grey">{t("New match", "تطابق جديد")}</ToneChip>}
        </div>
        {check.store ? (
          <ShopNameLink id={check.tenant_id} name={check.store.business_name} displayId={check.store.display_id} />
        ) : (
          <p className="font-semibold text-foreground">{storeName(null, lang)}</p>
        )}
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
        {check.matches.map((match) => {
          const { lead, name, number, status } = matchParts(match, lang);
          return (
            <p key={`${match.source}:${match.tenant_id}`} title={matchLine(match, lang)} className="text-[13px] text-foreground/80">
              {lead}{" "}
              {match.store ? (
                <Link href={`/merchants/${match.store.id}`} className="font-semibold text-foreground hover:underline">
                  <bdi>{name}</bdi>
                </Link>
              ) : (
                <bdi>{name}</bdi>
              )}
              {number && <> <bdi className="tabular-nums text-foreground/70">{number}</bdi></>}
              {status && <> <bdi>{status}</bdi></>}
            </p>
          );
        })}
        {check.staff_decision && check.decided_at && (
          <p className="text-xs text-foreground/70 pt-1">
            {(ar ? DECISION_LABEL_AR : DECISION_LABEL)[check.staff_decision]}
            {check.decided_by_email && (
              <>
                {` ${t("by", "من")} `}
                <bdi>{check.decided_by_email}</bdi>
              </>
            )}
            {t(",", "،")} {formatDayTime(check.decided_at, new Date(), lang)}
            {check.staff_reason ? `: ${check.staff_reason}` : ""}
          </p>
        )}
      </div>

      <div className="md:w-1/3">
        {check.store &&
          (check.needs_look || changing ? (
            <DecideActions check={check} onDone={() => setChanging(false)} />
          ) : (
            <button
              type="button"
              onClick={() => setChanging(true)}
              className="rounded-lg border border-[var(--card-border)] px-3 py-1.5 text-[13px] font-semibold text-foreground/80 transition-colors hover:bg-foreground/5"
            >
              {t("Change", "غيّر القرار")}
            </button>
          ))}
      </div>
    </div>
  );
}

/** The box's one line: its name, what stands beside it, and its button at the end. */
function PanelLine({ urgent = false, action, children }: { urgent?: boolean; action?: ReactNode; children?: ReactNode }) {
  const t = useT();
  return (
    <div className="flex min-h-[60px] items-center gap-x-3 px-4 py-2.5 md:px-5">
      <span
        className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", urgent ? TONE.red.soft : TONE.grey.soft)}
        aria-hidden="true"
      >
        <ShieldAlert className="h-4 w-4" />
      </span>
      <h2 className={cn("shrink-0 text-[15px] text-foreground", urgent ? "font-bold" : "font-semibold")}>
        {t("One trial per merchant", "تجربة وحدة لكل تاجر")}
      </h2>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">{children}</div>
      {action}
    </div>
  );
}

const CARD = "pastel-card overflow-hidden";

/**
 * Stores that matched an earlier store that is not paying (Fermi B5, one free
 * trial per merchant), folded to one line above the shops staff call (Ali's
 * pick, idea d5): red with a count while a store waits for a decision, quiet
 * when none does. It opens in place, open rows first; staff give the trial
 * back, end it, or mark it checked, each with a reason in the log. The
 * merchant never sees why. Closed on every visit; open or closed, it stays so
 * while the person is on the page, in both views.
 */
export function TrialChecksPanel() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rowsId = useId();
  const pageRead = useQuery<TrialChecksResponse>({
    queryKey: TRIAL_CHECKS_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/trial-checks"), "the trial checks");
      return res.json();
    },
    staleTime: 30_000,
  });
  const { data, isError, error, refetch, isFetching } = pageRead;
  const what = t("the one-trial checks", "فحوصات التجربة الوحدة");

  // A failure stays in the line, so the shops under it, which did load, stay in view.
  if (isError && !data) {
    return (
      <section className={CARD}>
        <PanelLine>
          <LoadFailedLine what={what} error={error} onRetry={() => refetch()} retrying={isFetching} />
        </PanelLine>
      </section>
    );
  }
  // The line keeps its place while it is read, so the page under it does not move.
  if (!data) {
    return (
      <section className={CARD}>
        <PanelLine>
          <p className="text-[13px] text-foreground/70">{t("Loading...", "دا نحمّل...")}</p>
        </PanelLine>
      </section>
    );
  }

  const { summary, checks } = data;
  const urgent = summary.needs_look > 0;
  return (
    <section className={cn(CARD, "flex")}>
      {urgent && <div className={cn("w-2.5 shrink-0", TONE.red.strip)} aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <PanelLine
          urgent={urgent}
          action={
            checks.length > 0 && (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={rowsId}
                onClick={() => setOpen(!open)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition-colors",
                  urgent && !open
                    ? "bg-[#1E1E1E] text-white hover:bg-black dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90"
                    : "border border-[var(--card-border)] text-foreground/80 hover:bg-foreground/5",
                )}
              >
                {open ? t("Close", "سد") : t("Open", "افتح")}
                <ChevronDown className={cn("h-4 w-4", open && "rotate-180")} aria-hidden="true" />
              </button>
            )
          }
        >
          {urgent && (
            <ToneChip tone="red" className="text-[13px]">
              <span className="name-dir">{t(`${summary.needs_look} to check`, `${summary.needs_look} لازم تنشاف`)}</span>
            </ToneChip>
          )}
          <p className="text-[13px] text-foreground/70">
            {checks.length === 0
              ? t("Nothing to check. No store flagged.", "ماكو شي ينشاف. ماكو متجر متعلّم.")
              : urgent
                ? t(`${summary.no_trial} no trial, ${summary.review} to review`, `${summary.no_trial} بلا تجربة، ${summary.review} للمراجعة`)
                : t("Nothing to check. Every flagged store has a decision.", "ماكو شي ينشاف. كل متجر متعلّم إله قرار.")}
          </p>
          <StaleLine read={pageRead} what={what} kept="list" className="basis-full" />
        </PanelLine>
        {/* Hidden, not taken away: a reason half typed is still there when the box opens again. */}
        <div id={rowsId} hidden={!open} className="divide-y divide-[var(--card-border)] border-t border-[var(--card-border)] empty:hidden">
          {checks.map((check) => (
            <CheckRow key={check.tenant_id} check={check} />
          ))}
        </div>
      </div>
    </section>
  );
}
