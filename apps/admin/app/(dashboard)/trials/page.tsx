"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, Loader2, Plus } from "lucide-react";
import { NOT_TRIAL, isStaffReason } from "@/lib/billing-lock-tools";
import { keptRequestIds, requestKey, shopKey } from "@/lib/request-ids";
import { failureOf, sendJson } from "@/lib/send-json";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { okOrLoadFailure } from "@/lib/load-failure";
import { useCan } from "@/hooks/use-admin-auth";
import { TrialChecksPanel } from "@/components/trials/trial-checks-panel";
import { TrialToolsSection } from "@/components/trials/trial-tools-section";
import { UnfinishedSignupsSection } from "@/components/trials/unfinished-signups-section";
import { TrialsViewSwitch, useTrialsView } from "@/components/trials/trials-view-switch";
import { TrialFilterChips } from "@/components/trials/trial-filter-chips";
import { TrialFollowUpLine } from "@/components/trials/trial-follow-up-line";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useUnfinishedSignups } from "@/hooks/use-unfinished-signups";
import { unfinishedCounts } from "@/lib/unfinished-signups";
import {
  TRIAL_FOLLOW_UP_KEY,
  inTrialFilter,
  trialFilterCounts,
  trialBar,
  trialFollowUpResponseSchema,
  type TrialBarTone,
  type TrialFilter,
  type TrialFollowUpRow,
} from "@/lib/trial-pipeline";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { EmptyState, PageHead, SkeletonRows } from "@/components/shared/kit";
import { ShopNameLink } from "@/components/shared/shop-name-link";
import { cityName } from "@/lib/shop-city";
import { SHOPS_AR, countAr, daysAr, formatCount, formatDayTime, formatIQD } from "@/lib/format";
import { ConsoleLangProvider, useConsoleLang, useMerchantsLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { TRIAL_ENDING_DAYS } from "@/lib/baghdad-day";
import { adminFetch } from "@/lib/admin-fetch";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Trial {
  id: string;
  business_name: string;
  slug: string;
  plan: string;
  status: string;
  trial_ends_at: string;
  city: string | null;
  contact_email: string | null;
  created_at: string;
  balance_iqd: number;
  days_remaining: number;
  is_expired: boolean;
  /** The shop's day on the Baghdad calendar, Day 1 on signup (lib/trial-day). */
  trial_day: number;
  /** Paused while on trial: its days still run, and free days wait until the pause is lifted. */
  paused: boolean;
}

interface TrialsSummary {
  total: number;
  expiringSoon: number;
  expired: number;
  healthy: number;
}

interface TrialsResponse {
  trials: Trial[];
  summary: TrialsSummary;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Where a trial stands, in Baghdad calendar days (see the trials route). */
function trialDayLabel(
  { is_expired, days_remaining: days }: Pick<Trial, "is_expired" | "days_remaining">,
  lang: ConsoleLang,
): string {
  if (lang === "ar") {
    if (is_expired) return days === 0 ? "التجربة خلصت اليوم" : `التجربة خلصت قبل ${daysAr(-days)}`;
    if (days === 0) return "تخلص اليوم";
    if (days === 1) return "تخلص باجر";
    return `باقي ${daysAr(days)}`;
  }
  if (is_expired) {
    return days === 0 ? "Trial ended today" : `Trial ended ${-days} day${days === -1 ? "" : "s"} ago`;
  }
  if (days === 0) return "Ends today";
  if (days === 1) return "Ends tomorrow";
  return `${days} days left`;
}

/** The header line: an ended trial that is not paid yet is no longer "on trial". */
function trialsLine({ total, expired }: TrialsSummary, lang: ConsoleLang): string {
  const running = total - expired;
  if (lang === "ar") {
    const onTrialAr = `${countAr(running, SHOPS_AR)} بالتجربة`;
    return expired > 0 ? `${onTrialAr}، ${expired} خلصت تجربتهم وبعد ما دفعوا` : onTrialAr;
  }
  const onTrial = `${running} ${running === 1 ? "shop" : "shops"} on trial`;
  return expired > 0 ? `${onTrial}, ${expired} ended and not paid yet` : onTrial;
}

/** The bar's fill, its track and the words under it, by how the trial stands (lib/trial-pipeline trialBar). */
const BAR_TONE: Record<TrialBarTone, { fill: string; track: string; ink: string }> = {
  running: { fill: "bg-green-500", track: "bg-green-500/15", ink: "text-[var(--ink-green)]" },
  ending: { fill: "bg-amber-500", track: "bg-amber-500/15", ink: "text-[var(--ink-amber)]" },
  last: { fill: "bg-red-500", track: "bg-red-500/15", ink: "text-[var(--ink-red)]" },
  ended: { fill: "bg-gray-400", track: "bg-gray-200", ink: "text-foreground/70" },
};

// ---------------------------------------------------------------------------
// Extend Button Component
// ---------------------------------------------------------------------------

function ExtendTrialButton({ tenantId }: { tenantId: string }) {
  const t = useT();
  const ar = useConsoleLang() === "ar";
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");
  const reasonOk = isStaffReason(reason);
  const queryClient = useQueryClient();
  // One id per ask, kept in this browser: a retry after a lost answer, a
  // reload, or the shop page's free trial days for the same shop and days
  // extends the trial once (round 21, structure new 7).
  const [requestIds] = useState(() => keptRequestIds("free-days"));

  const mutation = useMutation({
    mutationFn: async (days: number) => {
      const request_id = requestIds.idFor(requestKey(shopKey(tenantId), "trial", days));
      const answer = await sendJson("/api/trials/extend", { tenant_id: tenantId, days, reason: reason.trim(), request_id });
      if (!answer.ok) {
        const failure = failureOf(answer.status, answer.data, t("Failed to extend trial", "ما كدرنا نمدّد التجربة"));
        throw ar && failure.message === NOT_TRIAL.error ? new Error("هذا المتجر مو بالتجربة بعد") : failure;
      }
      return answer.data;
    },
    onSuccess: () => {
      requestIds.done();
      queryClient.invalidateQueries({ queryKey: ["admin", "trials"] });
      setIsOpen(false);
      setReason("");
    },
  });

  const presets = [3, 7, 14, 30].map((days) => ({ label: ar ? `+${daysAr(days)}` : `+${days} days`, days }));

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--card-bg)] hover:bg-foreground/5 text-foreground text-xs font-semibold transition-colors border border-[var(--card-border)]"
      >
        <Plus className="w-3.5 h-3.5" />
        {t("Extend", "مدّد")}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <StaffReasonInput
        value={reason}
        onChange={setReason}
        placeholder={t("Why? (saved in the log)", "ليش؟ (ينحفظ بالسجل)")}
        className="w-48"
      />
      {presets.map((p) => (
        <button
          key={p.days}
          onClick={() => mutation.mutate(p.days)}
          disabled={mutation.isPending || !reasonOk}
          className="px-2.5 py-1 rounded-lg bg-foreground/5 hover:bg-foreground/10 text-xs font-semibold text-foreground/70 hover:text-foreground transition-all border border-[var(--card-border)] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {p.label}
        </button>
      ))}
      <button
        onClick={() => setIsOpen(false)}
        className="px-2 py-1 rounded-lg text-xs text-foreground/70 hover:text-foreground transition-colors"
      >
        {t("Cancel", "إلغاء")}
      </button>
      {mutation.isPending && (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-foreground/70" />
      )}
      {mutation.isError && (
        <span className="text-xs text-[var(--ink-red)] font-medium">
          {mutation.error.message}
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * Trials in Arabic by default (Ali, 16 Dec 2026), with the Merchants page's
 * switch and the same kept choice. Left to right in both: lang only.
 */
export default function TrialsPage() {
  const [lang, setLang] = useMerchantsLang();
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <TrialsView langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />} />
      </div>
    </ConsoleLangProvider>
  );
}

function TrialsView({ langSwitch }: { langSwitch: ReactNode }) {
  const t = useT();
  const lang = useConsoleLang();
  const pageRead = useQuery<TrialsResponse>({
    queryKey: ["admin", "trials"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/trials"), "the trials");
      return res.json();
    },
    staleTime: 30_000,
  });
  const { data, isLoading, isError, error, refetch, isFetching } = pageRead;
  // The follow-up facts have their own read: when it fails, the list stays (round 18).
  const followUp = useQuery({
    queryKey: TRIAL_FOLLOW_UP_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/trials/follow-up"), "the follow-up facts");
      return trialFollowUpResponseSchema.parse(await res.json()).trials;
    },
    staleTime: 30_000,
  });
  const followUps = useMemo(
    () => new Map<string, TrialFollowUpRow>((followUp.data ?? []).map((row) => [row.id, row])),
    [followUp.data],
  );
  const [filter, setFilter] = useState<TrialFilter>("all");
  const now = useLiveTick(60_000);
  const can = useCan();
  // Only staff who may lift a pause are sent to the shop page to lift it.
  const canLift = can("reactivate_tenant");
  const canLogCall = can("handle_support");
  // Build plan package 2: the 7-day track is the first view; the list stays as it was.
  const [savedView, setView] = useTrialsView();
  // People who left the sign-up: for logins that message them; the count is of those who still wait.
  const canMessage = can("handle_support");
  const unfinished = useUnfinishedSignups(canMessage).data;
  const view = savedView === "unfinished" && !canMessage ? "track" : savedView;

  const trials = data?.trials ?? [];
  const summary = data?.summary ?? { total: 0, expiringSoon: 0, expired: 0, healthy: 0 };

  // Sort: expired first, then by days_remaining ascending (most urgent first)
  const sortedTrials = [...trials].sort((a, b) => {
    if (a.is_expired && !b.is_expired) return -1;
    if (!a.is_expired && b.is_expired) return 1;
    return a.days_remaining - b.days_remaining;
  });
  // The chips filter by the follow-up facts; until they are read, every shop shows.
  const shownFilter: TrialFilter = followUp.data ? filter : "all";
  const shownTrials = sortedTrials.filter((trial) => inTrialFilter(followUps.get(trial.id), shownFilter));

  return (
    <div className="p-4 md:p-6 space-y-4">
      {/* Header */}
      <PageHead
        title={t("Trials", "التجارب")}
        note={
          isLoading
            ? t("Loading...", "دا نحمّل...")
            : data
              ? trialsLine(data.summary, lang)
              : t("Could not count the shops on trial.", "ما كدرنا نحسب المتاجر اللي بالتجربة.")
        }
      >
        {langSwitch}
        <TrialsViewSwitch view={view} onChange={setView} unfinished={canMessage ? unfinished && unfinishedCounts(unfinished).waiting : null} />
      </PageHead>
      <StaleLine read={pageRead} what={t("the trials", "التجارب")} />

      {/* Stores that matched an earlier store (Fermi B5) */}
      <TrialChecksPanel />

      {view === "track" ? (
        <TrialToolsSection />
      ) : view === "unfinished" ? (
        <UnfinishedSignupsSection />
      ) : isError && !data ? (
        <LoadError what={t("the trials", "التجارب")} shows="list" error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : (
      <>

      {/* Headline numbers, each naming its window (board v6: one surface). */}
      <NumberStrip columns={3} label={t("Trial numbers", "أرقام التجارب")}>
        <NumberCell label={t("Shops on trial, now", "متاجر بالتجربة، هسه")} value={isLoading ? "..." : formatCount(summary.total - summary.expired)} />
        <NumberCell
          label={t(`Ending in ${TRIAL_ENDING_DAYS} days or less`, `تخلص خلال ${TRIAL_ENDING_DAYS} أيام أو أقل`)}
          value={isLoading ? "..." : formatCount(summary.expiringSoon)}
          alert={summary.expiringSoon > 0}
        />
        <NumberCell
          label={t("Trial ended, not paid yet", "التجربة خلصت، وبعد ما دفع")}
          value={isLoading ? "..." : formatCount(summary.expired)}
          note={summary.expired > 0 ? t("Needs a call or a decision", "يحتاج اتصال أو قرار") : undefined}
        />
      </NumberStrip>

      {/* Follow-up chips (B12 item 1): above the list, which stays as it was. */}
      {sortedTrials.length > 0 && followUp.data && (
        <TrialFilterChips
          value={shownFilter}
          counts={trialFilterCounts(sortedTrials.map((trial) => trial.id), followUps)}
          onChange={setFilter}
        />
      )}
      {followUp.isError && !followUp.data && (
        <LoadError compact what={t("the follow-up facts", "معلومات المتابعة")} error={followUp.error} onRetry={() => followUp.refetch()} retrying={followUp.isFetching} />
      )}
      <StaleLine read={followUp} what={t("the follow-up facts", "معلومات المتابعة")} />

      {/* Trial List */}
      {isLoading ? (
        <SkeletonRows count={6} row="h-[124px]" />
      ) : sortedTrials.length === 0 ? (
        <div className="pastel-card">
          <EmptyState icon={Clock} title={t("No shops on trial", "ماكو متاجر بالتجربة")}>
            {t("No shop is on a trial, or past one and not paid yet.", "ماكو متجر بالتجربة، ولا متجر خلصت تجربته وما دفع.")}
          </EmptyState>
        </div>
      ) : shownTrials.length === 0 ? (
        <div className="pastel-card px-6 py-10 text-center text-sm text-foreground/70">{t("No shop in this group right now.", "ماكو متجر بهاي المجموعة هسه.")}</div>
      ) : (
        <div className="pastel-card divide-y divide-[var(--card-border)]">
          {shownTrials.map((trial) => {
            const row = followUps.get(trial.id);
            const bar = trialBar(trial);
            const tone = BAR_TONE[bar.tone];
            const place = [trial.slug, trial.city ? cityName(trial.city, lang) : null].filter(Boolean).join(" \u00b7 ");
            return (
              <div key={trial.id}>
                <div className="p-4 md:p-5 flex flex-col md:flex-row md:items-center gap-4">
                  {/* Left: Business info */}
                  <div className="md:w-1/4 min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-foreground/5 flex items-center justify-center text-foreground/70 font-bold text-xs shrink-0">
                        {trial.business_name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <ShopNameLink id={trial.id} name={trial.business_name} displayId={null} />
                        <p className="text-xs text-foreground/70 truncate" title={place}>
                          {place}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Center: Countdown bar */}
                  <div className="md:flex-1 min-w-0">
                    <div className={`h-2.5 rounded-full ${tone.track} overflow-hidden`}>
                      <div
                        className={`h-full rounded-full ${tone.fill} transition-all duration-500`}
                        style={{ width: `${bar.percent}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between mt-1.5">
                      <p className={`text-xs font-semibold ${tone.ink}`}>
                        {trialDayLabel(trial, lang)}
                      </p>
                      <p className="text-xs text-foreground/70">
                        {formatDayTime(trial.trial_ends_at, new Date(), lang)}
                      </p>
                    </div>
                  </div>

                  {/* Right: Balance + Extend */}
                  <div className="md:w-1/4 flex items-center justify-between md:justify-end gap-3">
                    <span className="shrink-0 whitespace-nowrap text-sm font-medium tabular-nums text-foreground/70">
                      {formatIQD(trial.balance_iqd)}
                    </span>
                    {trial.paused && canLift ? (
                      // The database gives trial days only to a shop on trial, not a paused one.
                      <Link
                        href={`/merchants/${trial.id}`}
                        title={t("Lift the pause on the shop page to give days", "شيل الإيقاف من صفحة المتجر حتى تنطي أيام")}
                        className="whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-semibold text-foreground/70 hover:text-foreground border border-[var(--card-border)] transition-colors"
                      >
                        {t("Paused", "متوقف مؤقتاً")}
                      </Link>
                    ) : trial.paused ? (
                      <span
                        title={t("Ask a super admin to lift the pause", "اطلب من سوبر أدمن يشيل الإيقاف")}
                        className="whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-semibold text-foreground/70 border border-[var(--card-border)]"
                      >
                        {t("Paused", "متوقف مؤقتاً")}
                      </span>
                    ) : can("extend_trial") ? (
                      // Trial days are for super admins only (Ali, 16 Dec).
                      <ExtendTrialButton tenantId={trial.id} />
                    ) : null}
                  </div>
                </div>
                {row && (
                  <div className="-mt-1 px-4 pb-4 md:px-5 md:pb-5">
                    <TrialFollowUpLine row={row} shopName={trial.business_name} canLogCall={canLogCall} now={now} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      </>
      )}
    </div>
  );
}
