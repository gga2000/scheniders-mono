"use client";

import { GitBranch } from "lucide-react";
import { formatCount } from "@/lib/format";
import type { PipelineStage } from "@/types/dashboard";

interface OrderPipelineProps {
  pipeline: PipelineStage[] | undefined;
}

function SkeletonPipeline() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="flex gap-1 h-10 rounded-xl overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex-1 bg-foreground/[0.08]" />
        ))}
      </div>
      <div className="flex gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex-1 space-y-1">
            <div className="h-3 w-16 rounded bg-foreground/[0.06]" />
            <div className="h-3 w-8 rounded bg-foreground/[0.05]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function OrderPipeline({ pipeline }: OrderPipelineProps) {
  const total = pipeline ? pipeline.reduce((s, st) => s + st.count, 0) : 0;

  return (
    <div className="pastel-card flex flex-col p-5">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-xl bg-[var(--pastel-blue)]/40 flex items-center justify-center">
          <GitBranch className="w-4 h-4 text-[var(--ink-blue)]" />
        </div>
        <div>
          <h3 className="font-bold text-foreground text-sm">Order pipeline, last 90 days</h3>
          {pipeline && (
            <p className="text-xs text-foreground/70">
              {formatCount(total)} {total === 1 ? "order" : "orders"} in these stages
            </p>
          )}
        </div>
      </div>

      {!pipeline ? (
        <SkeletonPipeline />
      ) : pipeline.length === 0 ? (
        <p className="text-sm text-foreground/70 py-6 text-center">
          No orders in the last 90 days.
        </p>
      ) : (
        <div className="flex flex-1 flex-col divide-y divide-[var(--card-border)]">
          {pipeline.map((stage) => {
            const widthPct = total > 0 ? (stage.count / total) * 100 : 0;
            return (
              <div key={stage.status} className="flex flex-1 flex-col justify-center py-3 first:pt-0 last:pb-0">
                <div className="mb-2 flex items-baseline justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: stage.color }}
                    />
                    <span className="text-sm font-semibold text-foreground">
                      {stage.label}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="text-xl font-bold tracking-tight text-foreground">
                      {formatCount(stage.count)}
                    </span>
                    <span className="w-8 text-right text-xs text-foreground/70">
                      {stage.pct}%
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full rounded-full bg-foreground/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: stage.count > 0 ? `${Math.max(widthPct, 1)}%` : 0,
                      backgroundColor: stage.color,
                      opacity: 0.8,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
