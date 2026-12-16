"use client";

import { Fragment } from "react";
import { useConsoleLang } from "@/lib/console-lang";
import { STEP_LABEL, trackCircles, type TrackCircle, type TrialTrack } from "@/lib/trial-tracks";
import { cn } from "@/lib/utils";
import { STEP_ICON } from "./trial-step-icons";

/** What one circle says to a pointer and a screen reader. */
function circleWords(circle: TrackCircle, lang: "en" | "ar"): string {
  const ar = lang === "ar";
  const parts = [ar ? `اليوم ${circle.day}` : `Day ${circle.day}`];
  if (circle.done.length > 0) parts.push(circle.done.map((k) => STEP_LABEL[k][lang]).join(ar ? "، " : ", "));
  if (circle.today) parts.push(ar ? "هسه" : "today");
  if (circle.stuck) parts.push(ar ? `واكف على: ${STEP_LABEL[circle.stuck].ar}` : `stuck at: ${STEP_LABEL[circle.stuck].en}`);
  return parts.join(" · ");
}

/**
 * A trial as 7 circles, day 1 on the left (build plan screen 2): an icon on
 * the day each setup step was done, a ring on today, and, when the shop has
 * not done its next step, that step's icon in amber on today's circle. The
 * line between two circles fills as the days pass.
 */
export function TrialTrackLine({ track, now }: { track: TrialTrack; now: Date }) {
  const lang = useConsoleLang();
  const circles = trackCircles(track, now);
  return (
    <ol
      className="flex min-w-0 items-center"
      aria-label={lang === "ar" ? "أيام التجربة السبعة" : "The 7 trial days"}
    >
      {circles.map((circle, i) => {
        const [first, ...more] = circle.done;
        const Icon = first ? STEP_ICON[first] : circle.stuck ? STEP_ICON[circle.stuck] : null;
        const words = circleWords(circle, lang);
        return (
          <Fragment key={circle.day}>
            {i > 0 && (
              <li
                aria-hidden="true"
                className={cn("h-[3px] min-w-2 flex-1 rounded-full", circle.past || circle.today ? "bg-foreground/70" : "bg-foreground/10")}
              />
            )}
            <li className="relative shrink-0" title={words}>
              <span className="sr-only">{words}</span>
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums transition-colors",
                  first
                    ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]"
                    : circle.stuck
                      ? "bg-amber-100 text-amber-900 ring-2 ring-amber-400 dark:bg-amber-400/15 dark:text-amber-300"
                      : circle.today
                        ? "bg-[var(--card-bg)] text-foreground ring-2 ring-foreground"
                        : circle.past
                          ? "bg-foreground/[0.07] text-foreground/60"
                          : "border border-dashed border-foreground/20 text-foreground/40",
                  first && circle.today && "ring-2 ring-foreground ring-offset-2 ring-offset-[var(--card-bg)]",
                )}
              >
                {Icon ? <Icon className="h-4 w-4" /> : circle.day}
              </span>
              {more.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[var(--card-bg)] bg-emerald-600 px-1 text-[13px] font-bold leading-none text-white"
                >
                  +{more.length}
                </span>
              )}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
