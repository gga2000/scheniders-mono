"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Hourglass, Sprout } from "lucide-react";
import { EmptyState } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount } from "@/lib/format";
import type { StaffTextOverrides } from "@/lib/staff-texts";
import type { TrialNumbers } from "@/lib/trial-numbers";
import type { TrialReminderRow } from "@/lib/trial-reminders";
import { STEP_LABEL, TRIAL_STEPS, sortTracks, trackState, type TrackState, type TrialTrack } from "@/lib/trial-tracks";
import { cn } from "@/lib/utils";
import { ExitReasonsCard } from "./exit-reasons-card";
import { TrialNumbersHero } from "./trial-numbers-hero";
import { TrialRemindersCard } from "./trial-reminders-card";
import { STEP_ICON } from "./trial-step-icons";
import { TrialTrackRow } from "./trial-track-row";

/** A part of the page: its data, or null with the line that says it could not be read. */
export type Part<T> = { data: T } | { failed: ReactNode };

type TrackFilter = "all" | "stuck" | "ending" | "left";

const FILTERS: { key: TrackFilter; en: string; ar: string }[] = [
  { key: "all", en: "All", ar: "الكل" },
  { key: "stuck", en: "Stuck", ar: "واكفين" },
  { key: "ending", en: "Ends today", ar: "يخلص اليوم" },
  { key: "left", en: "Ended, not paid", ar: "خلص وما دفع" },
];

function inFilter(state: TrackState, filter: TrackFilter): boolean {
  if (filter === "all") return true;
  if (filter === "stuck") return state === "stuck";
  if (filter === "ending") return state === "ends_today";
  return state === "ended" || state === "locked";
}

/** The six steps with their icons, once, so the circles read without hovering. */
function StepLegend() {
  const lang = useConsoleLang();
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-foreground/70">
      {TRIAL_STEPS.map((step, i) => {
        const Icon = STEP_ICON[step];
        return (
          <li key={step} className="inline-flex items-center gap-1.5">
            <span className="tabular-nums text-foreground/45">{i + 1}</span>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {STEP_LABEL[step][lang]}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Package 2, screen 2: every shop on its 7-day trial. The month's numbers in
 * the dark band first, then one card per shop with its track (stuck shops
 * and the ones ending today on top), then why shops left and the reminders
 * that go out by themselves. Takes everything as props: the Trials page
 * reads the data, the Previews page passes invented shops.
 */
export function TrialToolsView({
  tracks,
  numbers,
  reminders,
  overrides,
  now,
  canMarkLeft,
  canSwitchReminders,
}: {
  tracks: Part<TrialTrack[]> | null;
  numbers: Part<TrialNumbers> | null;
  reminders: Part<TrialReminderRow[]> | null;
  overrides: StaffTextOverrides;
  now: Date;
  canMarkLeft: boolean;
  canSwitchReminders: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [filter, setFilter] = useState<TrackFilter>("all");

  const sorted = useMemo(() => (tracks && "data" in tracks ? sortTracks(tracks.data, now) : []), [tracks, now]);
  const states = useMemo(() => sorted.map((track) => trackState(track, now)), [sorted, now]);
  const counts = useMemo(() => {
    const out: Record<TrackFilter, number> = { all: sorted.length, stuck: 0, ending: 0, left: 0 };
    for (const state of states) {
      for (const f of ["stuck", "ending", "left"] as const) if (inFilter(state, f)) out[f] += 1;
    }
    return out;
  }, [sorted, states]);
  const shown = sorted.filter((_, i) => inFilter(states[i] ?? "on_track", filter));

  return (
    <div className="space-y-5">
      {numbers === null ? (
        <div className="h-[148px] animate-pulse rounded-2xl bg-foreground/[0.08]" aria-label={t("Loading the numbers", "دنقرا الأرقام")} />
      ) : "data" in numbers ? (
        <TrialNumbersHero numbers={numbers.data} />
      ) : (
        numbers.failed
      )}

      <section aria-label={t("Shops on their 7 days", "المتاجر بأيامها السبعة")} className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1.5">
            <h2 className="text-[17px] font-semibold text-foreground">{t("Shops on their 7 days", "المتاجر بأيامها السبعة")}</h2>
            <StepLegend />
          </div>
          {sorted.length > 0 && (
            <div role="group" aria-label={t("Show", "اعرض")} className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors",
                    filter === f.key
                      ? "border-foreground bg-foreground text-background"
                      : "border-foreground/15 bg-background text-foreground/75 hover:border-foreground/35",
                  )}
                >
                  {lang === "ar" ? f.ar : f.en}
                  <span className="tabular-nums opacity-70">{formatCount(counts[f.key])}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {tracks === null ? (
          <div className="space-y-2.5" aria-label={t("Loading the shops", "دنقرا المتاجر")}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-foreground/[0.06]" />
            ))}
          </div>
        ) : "failed" in tracks ? (
          tracks.failed
        ) : sorted.length === 0 ? (
          <EmptyState icon={Sprout} title={t("No shop is on its trial now", "ماكو متجر بالتجربة هسه")}>
            {t("A new shop shows here the minute it signs up.", "أي متجر جديد يطلع هنا أول ما يسجل.")}
          </EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState icon={Hourglass} title={t("No shop in this group", "ماكو متجر بهاي المجموعة")} />
        ) : (
          <ul className="space-y-2.5">
            {shown.map((track) => (
              <li key={track.tenant_id}>
                <TrialTrackRow track={track} now={now} overrides={overrides} canMarkLeft={canMarkLeft} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 @min-[900px]:grid-cols-2 lg:grid-cols-2">
        {numbers && "data" in numbers && <ExitReasonsCard numbers={numbers.data} canMarkLeft={canMarkLeft} now={now} />}
        {reminders === null ? null : "data" in reminders ? (
          <TrialRemindersCard reminders={reminders.data} canSwitch={canSwitchReminders} now={now} />
        ) : (
          reminders.failed
        )}
      </div>
    </div>
  );
}
