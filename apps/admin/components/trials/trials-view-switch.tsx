"use client";

import { useCallback, useSyncExternalStore } from "react";
import { List, Route } from "lucide-react";
import { cn } from "@/lib/utils";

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

const VIEWS: { key: TrialsView; label: string; icon: typeof List }[] = [
  { key: "track", label: "7-day track", icon: Route },
  { key: "list", label: "List", icon: List },
];

/** Two buttons: the new 7-day track, or the list the page always had. */
export function TrialsViewSwitch({ view, onChange }: { view: TrialsView; onChange: (view: TrialsView) => void }) {
  return (
    <div role="group" aria-label="View" className="inline-flex rounded-xl border border-foreground/15 bg-background p-0.5">
      {VIEWS.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={view === key}
          onClick={() => onChange(key)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[13px] font-medium transition-colors",
            view === key ? "bg-foreground text-background" : "text-foreground/70 hover:text-foreground",
          )}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
