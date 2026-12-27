"use client";

import { Wallet } from "lucide-react";
import { HomeChart } from "@/components/dashboard/home-chart";
import type { TopUpPattern } from "@/types/dashboard";

interface TopUpPatternsProps {
  patterns: TopUpPattern[] | undefined;
}

const loadChart = () => import("@/components/dashboard/topup-patterns-chart").then((m) => m.TopUpPatternsChart);

function Skeleton() {
  return (
    <div className="h-[220px] w-full rounded-xl bg-gray-200/30 animate-pulse mt-4" />
  );
}

export function TopUpPatterns({ patterns }: TopUpPatternsProps) {
  return (
    <div className="pastel-card flex flex-col p-5">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-xl bg-[var(--pastel-blue)]/40 flex items-center justify-center">
          <Wallet className="w-4 h-4 text-[var(--ink-blue)]" />
        </div>
        <h3 className="font-bold text-foreground text-sm">Top-up patterns, last 90 days</h3>
      </div>

      {!patterns ? (
        <Skeleton />
      ) : patterns.every((pattern) => pattern.count === 0) ? (
        <p className="text-sm text-foreground/70 text-center py-8">
          No top-ups in the last 90 days.
        </p>
      ) : (
        <>
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground/70">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--pastel-blue)]" aria-hidden="true" />
            Top-ups, left scale
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-[var(--ink-amber)]" aria-hidden="true" />
            Average amount in IQD, right scale
          </span>
        </div>
        <div className="min-h-[220px] w-full flex-1">
          <HomeChart load={loadChart} props={{ patterns }} />
        </div>
        </>
      )}
    </div>
  );
}
