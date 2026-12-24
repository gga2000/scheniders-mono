"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Flag } from "lucide-react";
import { PAYING_GOAL_KEY, usePayingGoal } from "@/hooks/use-paying-goal";
import { formatCount, formatDateKey } from "@/lib/format";
import { sendStep } from "@/lib/send-json";
import { StaleLine } from "@/components/shared/stale-line";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { SettingSwitch } from "./setting-switch";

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

  // A goal that could not be read is not "no goal": someone would set it again.
  const unread = read.isError && !read.data;
  const shown = goal !== null && !goal.hidden;

  return (
    <div className="pastel-card p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-foreground/5">
            <Flag className="h-4 w-4 text-foreground/70" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Goal line on the Dashboard</h2>
            {unread ? (
              <LoadFailedLine className="mt-0.5" what="the goal" error={read.error} onRetry={() => void read.refetch()} retrying={read.isFetching} />
            ) : (
            <p className="mt-0.5 text-[13px] text-foreground/70">
              {read.isLoading
                ? "Reading the goal..."
                : goal
                  ? `Goal: ${formatCount(goal.target)} paying shops by ${formatDateKey(goal.by, true)}. `
                  : "No goal yet. "}
              {canEdit && !read.isLoading && (
                <Link href="/grow" className="font-semibold text-foreground underline-offset-2 hover:underline">
                  {goal ? "Change it on Grow" : "Set one on Grow"}
                </Link>
              )}
            </p>
            )}
          </div>
        </div>
        {!unread && !read.isLoading && (
          <SettingSwitch checked={shown} disabled={!canEdit || !goal || busy} onChange={() => void toggle()} label="Show the goal line on the Dashboard" />
        )}
      </div>
      <StaleLine read={read} what="the goal" kept="settings" className="mt-2" />
      {failed && <p className="mt-2 text-[13px] text-[var(--ink-red)]">{failed}</p>}
    </div>
  );
}
