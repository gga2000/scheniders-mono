"use client";

import { Clock } from "lucide-react";
import { HomeChart } from "@/components/dashboard/home-chart";
import type { TimeToFirstOrderBucket } from "@/types/dashboard";

const loadChart = () => import("@/components/dashboard/time-to-first-order-chart").then((m) => m.TimeToFirstOrderChart);

interface TimeToFirstOrderProps {
  buckets: TimeToFirstOrderBucket[] | undefined;
}

function Skeleton() {
  return (
    <div className="h-[220px] w-full rounded-xl bg-gray-200/30 animate-pulse mt-4" />
  );
}

export function TimeToFirstOrder({ buckets }: TimeToFirstOrderProps) {
  return (
    <div className="pastel-card flex flex-col p-5">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-xl bg-[var(--pastel-purple)]/40 flex items-center justify-center">
          <Clock className="w-4 h-4 text-[var(--ink-violet)]" />
        </div>
        <h3 className="font-bold text-foreground text-sm">
          Time to first order, every shop
        </h3>
      </div>

      {!buckets ? (
        <Skeleton />
      ) : buckets.every((bucket) => bucket.count === 0) ? (
        <p className="text-sm text-foreground/70 text-center py-8">
          No shops yet.
        </p>
      ) : (
        <div className="min-h-[220px] w-full flex-1">
          <HomeChart load={loadChart} props={{ buckets }} />
        </div>
      )}
    </div>
  );
}
