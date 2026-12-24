"use client";

import Link from "next/link";
import { Trophy } from "lucide-react";
import { Sparkline } from "@/components/shared/sparkline";
import type { LeaderboardEntry } from "@/types/dashboard";
import { formatCount, formatIQD } from "@/lib/format";
import { shopInk } from "@/lib/shop-ink";

interface TopMerchantsProps {
  merchants: LeaderboardEntry[] | undefined;
}



function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 py-3 border-b border-[var(--card-border)] last:border-0 animate-pulse">
      <div className="w-6 h-6 rounded bg-foreground/[0.08]" />
      <div className="w-8 h-8 rounded-full bg-foreground/[0.08]" />
      <div className="flex-1 space-y-1.5">
        <div className="h-3.5 w-28 rounded bg-foreground/[0.08]" />
        <div className="h-2.5 w-16 rounded bg-foreground/[0.06]" />
      </div>
      <div className="h-4 w-20 rounded bg-foreground/[0.06]" />
    </div>
  );
}

export function TopMerchants({ merchants }: TopMerchantsProps) {
  const maxRevenue = merchants
    ? Math.max(...merchants.map((m) => m.revenue), 1)
    : 1;

  return (
    <div className="pastel-card p-5">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-xl bg-[var(--pastel-yellow)]/40 flex items-center justify-center">
          <Trophy className="w-4 h-4 text-[var(--ink-amber)]" />
        </div>
        <h3 className="font-bold text-foreground text-sm">Top merchants, last 90 days</h3>
      </div>

      {!merchants ? (
        <div>
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonRow key={i} />
          ))}
        </div>
      ) : merchants.length === 0 ? (
        <p className="text-sm text-foreground/70 py-6 text-center">
          No merchant data yet.
        </p>
      ) : (
        <div>
          {merchants.map((merchant, idx) => {
            const proportion = (merchant.revenue / maxRevenue) * 100;
            return (
              <Link
                key={merchant.tenantId}
                href={`/merchants/${merchant.tenantId}`}
                className="flex items-center gap-2 py-2 border-b border-[var(--card-border)] last:border-0 hover:bg-foreground/[0.04] transition-colors rounded-lg px-1 -mx-1"
              >
                {/* Rank */}
                <span className="w-5 text-center text-sm font-bold text-foreground/70 flex-shrink-0">
                  {idx + 1}
                </span>

                {/* Avatar */}
                <div className="w-8 h-8 rounded-full bg-foreground/10 flex items-center justify-center text-foreground text-xs font-bold flex-shrink-0">
                  {merchant.businessName.charAt(0).toUpperCase()}
                </div>

                {/* Name, orders and sales */}
                <div className="flex-1 min-w-0">
                  {/* The name has the line to itself, beside its small chart; the figures sit under it. */}
                  <div className="flex items-center gap-2">
                    <p className="name-dir min-w-0 flex-1 truncate text-sm font-semibold text-foreground" title={merchant.businessName}>
                      {merchant.businessName}
                    </p>
                    <div className="w-12 shrink-0">
                      <Sparkline data={merchant.sparkline} color={shopInk(merchant.primaryColor)} height={18} />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-1 whitespace-nowrap text-xs tabular-nums">
                    <span className="text-foreground/70">
                      {formatCount(merchant.orderCount)} {merchant.orderCount === 1 ? "order" : "orders"}
                    </span>
                    <span className="font-bold text-foreground">{formatIQD(merchant.revenue)}</span>
                  </div>
                  {/* Progress bar */}
                  <div className="mt-1 h-1 w-full rounded-full bg-[var(--card-border)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${proportion}%`,
                        backgroundColor: shopInk(merchant.primaryColor),
                      }}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
