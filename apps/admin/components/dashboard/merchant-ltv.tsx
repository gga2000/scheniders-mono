"use client";

import { TrendingUp } from "lucide-react";
import { HomeChart } from "@/components/dashboard/home-chart";
import { AnimatedCounter } from "@/components/shared/animated-counter";
import type { DashboardV2Stats } from "@/types/dashboard";
import { formatIQD } from "@/lib/format";

interface MerchantLTVProps {
  data: DashboardV2Stats["merchantLTV"] | undefined;
}

const loadChart = () => import("@/components/dashboard/merchant-ltv-chart").then((m) => m.MerchantLTVChart);

function Skeleton() {
  return (
    <div className="space-y-4 mt-4">
      <div className="h-8 w-40 rounded-lg bg-gray-200/40 animate-pulse" />
      <div className="h-[180px] w-full rounded-xl bg-gray-200/30 animate-pulse" />
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-8 rounded-lg bg-gray-200/30 animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export function MerchantLTV({ data }: MerchantLTVProps) {
  return (
    <div className="pastel-card p-5">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-xl bg-[var(--pastel-green)]/40 flex items-center justify-center">
          <TrendingUp className="w-4 h-4 text-[var(--ink-green)]" />
        </div>
        <h3 className="font-bold text-foreground text-sm">
          Merchant lifetime value, all time
        </h3>
      </div>

      {!data ? (
        <Skeleton />
      ) : (
        <>
          {/* Avg LTV */}
          <div className="mb-4">
            <p className="text-xs font-semibold text-foreground/70 mb-1">
              Average fees paid per shop
            </p>
            <AnimatedCounter
              value={data.avgLTV}
              suffix=" IQD"
              className="text-2xl font-bold text-foreground"
            />
          </div>

          {/* Distribution chart */}
          {data.distribution.some((bucket) => bucket.count > 0) && (
            <div style={{ width: "100%", height: 180 }} className="mb-4">
              <HomeChart load={loadChart} props={{ distribution: data.distribution }} />
            </div>
          )}

          {/* Top 5 merchants */}
          {data.topMerchants.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-foreground/70 mb-2">
                Top 5 by fees paid
              </p>
              <div className="space-y-1.5">
                {data.topMerchants.slice(0, 5).map((m, idx) => (
                  <div
                    key={m.tenantId}
                    className="flex items-center gap-3 py-1.5 px-2 rounded-lg bg-[var(--background)]/50"
                  >
                    <span className="text-xs font-bold text-foreground/70 w-5 text-center">
                      #{idx + 1}
                    </span>
                    <span className="text-sm font-medium text-foreground flex-1 name-dir truncate" title={m.businessName}>
                      {m.businessName}
                    </span>
                    <span className="text-sm font-semibold text-foreground">
                      {formatIQD(m.totalRevenue)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
