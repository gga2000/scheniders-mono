"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Segmented } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";

export type TrialsView = "track" | "list";

/** The Trials page's view, kept in this browser: the 7-day track until someone picks the list. */
const TRIALS_VIEW_KEY = "adminTrialsView";
const listeners = new Set<() => void>();

function readSaved(): TrialsView {
  try {
    return window.localStorage.getItem(TRIALS_VIEW_KEY) === "list" ? "list" : "track";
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

/** Two buttons: the new 7-day track, or the list the page always had. */
export function TrialsViewSwitch({ view, onChange }: { view: TrialsView; onChange: (view: TrialsView) => void }) {
  const t = useT();
  return (
    <Segmented
      label={t("View", "العرض")}
      value={view}
      onChange={onChange}
      options={[
        { value: "track", label: t("7-day track", "الأيام السبعة") },
        { value: "list", label: t("List", "قائمة") },
      ]}
    />
  );
}
