"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Flag, Loader2 } from "lucide-react";
import { PAYING_GOAL_KEY, usePayingGoal } from "@/hooks/use-paying-goal";
import { formatCount, formatDateKey } from "@/lib/format";
import { sendStep } from "@/lib/send-json";

/**
 * Settings: show or hide the paying-shops goal line on the Dashboard (build
 * plan idea 22). The goal itself is set on Grow.
 */
export function GoalLineCard({ canEdit }: { canEdit: boolean }) {
  const read = usePayingGoal();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const goal = read.data?.goal ?? null;

  async function toggle() {
    if (!goal) return;
    setBusy(true);
    setFailed(null);
    try {
      await sendStep("/api/grow/goal", { ...goal, hidden: !goal.hidden }, "PUT");
      await queryClient.invalidateQueries({ queryKey: PAYING_GOAL_KEY });
    } catch (error) {
      setFailed(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const shown = goal !== null && !goal.hidden;

  return (
    <div className="pastel-card p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-foreground/5">
            <Flag className="h-4 w-4 text-foreground/70" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold text-foreground">Goal line on the Dashboard</h2>
            <p className="mt-0.5 text-[13px] text-foreground/70">
              {read.isLoading
                ? "Reading the goal…"
                : goal
                  ? `Goal: ${formatCount(goal.target)} paying shops by ${formatDateKey(goal.by, true)}. `
                  : "No goal yet. "}
              {canEdit && (
                <Link href="/grow" className="font-semibold text-foreground underline-offset-2 hover:underline">
                  {goal ? "Change it on Grow" : "Set one on Grow"}
                </Link>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={shown}
          aria-label="Show the goal line on the Dashboard"
          disabled={!canEdit || !goal || busy}
          onClick={() => void toggle()}
          className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-foreground/15 transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-checked:bg-[#1E1E1E] dark:aria-checked:bg-white"
        >
          {busy ? (
            <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin text-white motion-reduce:animate-none" />
          ) : (
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none dark:bg-[#1E1E1E] ${shown ? "translate-x-5" : "translate-x-0.5"}`}
            />
          )}
        </button>
      </div>
      {failed && <p className="mt-2 text-[13px] text-[var(--ink-red)]">{failed}</p>}
    </div>
  );
}
