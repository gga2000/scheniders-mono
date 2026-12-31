"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Segmented } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import { formatCount } from "@/lib/format";

export type TrialsView = "track" | "list" | "unfinished";

/** The Trials page's view, kept in this browser: the 7-day track until someone picks another. */
const TRIALS_VIEW_KEY = "adminTrialsView";
const listeners = new Set<() => void>();

function readSaved(): TrialsView {
  try {
    const saved = window.localStorage.getItem(TRIALS_VIEW_KEY);
    return saved === "list" || saved === "unfinished" ? saved : "track";
  } catch {
    // A browser that refuses storage keeps the default.
    return "track";
  }
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useTrialsView(): [TrialsView, (view: TrialsView) => void] {
  const view = useSyncExternalStore(subscribe, readSaved, () => "track" as const);
  const setView = useCallback((next: TrialsView) => {
    try {
      window.localStorage.setItem(TRIALS_VIEW_KEY, next);
    } catch {
      // Storage refused: the page keeps the 7-day track.
    }
    for (const listener of listeners) listener();
  }, []);
  return [view, setView];
}

/**
 * The new 7-day track, the list the page always had, or the people who left
 * the sign-up before they had a shop. `unfinished`: how many of those wait for
 * a message (undefined until read), or null for a login that may not message them.
 */
export function TrialsViewSwitch({
  view,
  onChange,
  unfinished,
}: {
  view: TrialsView;
  onChange: (view: TrialsView) => void;
  unfinished: number | null | undefined;
}) {
  const t = useT();
  return (
    <Segmented
      label={t("View", "العرض")}
      value={view}
      onChange={onChange}
      options={[
        { value: "track", label: t("7-day track", "الأيام السبعة") },
        { value: "list", label: t("List", "قائمة") },
        ...(unfinished === null
          ? []
          : [
              {
                value: "unfinished" as const,
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    {t("Didn't finish sign-up", "ما كمّلوا التسجيل")}
                    {!!unfinished && (
                      <span className="rounded-full bg-amber-300 px-1.5 text-xs font-bold leading-5 tabular-nums text-amber-950">{formatCount(unfinished)}</span>
                    )}
                  </span>
                ),
              },
            ]),
      ]}
    />
  );
}
