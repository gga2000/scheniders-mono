"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Truck } from "lucide-react";
import { EmptyState, PageHead, SkeletonRows, TABLE_HEAD } from "@/components/shared/kit";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { ShopNameLink } from "@/components/shared/shop-name-link";
import { adminFetch } from "@/lib/admin-fetch";
import { dayOf } from "@/lib/baghdad-day";
import { formatCount, formatDateKey } from "@/lib/format";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { cn } from "@/lib/utils";
import { deliveredRateWatchSchema, farBelowLine, watchShopSchema, type WatchFlag } from "@/lib/delivered-rate-watch";

/** GET /api/delivered-rate-watch: the watch with each shop's flags and the rules it used. */
const watchResponseSchema = deliveredRateWatchSchema.extend({
  shops: z.array(watchShopSchema.extend({ flags: z.array(z.enum(["far_below_median", "stuck_parcels"])) })),
  flagged: z.number().int(),
  rules: z.object({
    farBelowMedianShare: z.number(),
    stuckFlagMin: z.number().int(),
    stuckAfterDays: z.number().int(),
    minShippedForRate: z.number().int(),
  }),
});

const FLAG_WORDS: Record<WatchFlag, (stuck: number) => string> = {
  far_below_median: () => "Rate far below median",
  stuck_parcels: (stuck) => `${formatCount(stuck)} stuck`,
};

const CHIP = "inline-flex whitespace-nowrap rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-medium text-[var(--ink-red)]";

/**
 * «Delivered rate» (Fermi B12 item 6; Ali's pick A, 22 Nov: a new page under
 * Merchants, admins only, nothing existing changes). A shop pays its
 * delivered-order fee only when it marks an order delivered, so a shop that
 * ships but rarely marks delivered is a fee we may not be getting. Flagged
 * shops come first, for a person to check; nothing here acts on a shop.
 */
export default function DeliveredRatePage() {
  const pageRead = useQuery({
    queryKey: ["admin", "delivered-rate-watch"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/delivered-rate-watch"), "the delivered rate");
      return watchResponseSchema.parse(await res.json());
    },
    staleTime: 60_000,
    refetchInterval: pollEvery(300_000),
  });
  const { data, error, isLoading, isError, isFetching, refetch } = pageRead;

  if (isError && !data) {
    return (
      <div className="p-4 md:p-6 space-y-5">
        <PageHead title="Delivered rate" />
        <LoadError what="the delivered rate" onRetry={() => refetch()} retrying={isFetching} error={error} />
      </div>
    );
  }

  // Flagged shops first, each group in the database's order: lowest rate, then most stuck.
  const shops = data ? [...data.shops].sort((a, b) => Number(b.flags.length > 0) - Number(a.flags.length > 0)) : [];
  const withRate = shops.filter((s) => s.rate !== null).length;

  return (
    <div className="p-4 md:p-6 space-y-5">
      <PageHead
        title="Delivered rate"
        note={
          data
            ? `Orders made ${formatDateKey(dayOf(data.window_from), false)} to ${formatDateKey(dayOf(data.window_to), false)}, each shop against the median.`
            : "Each shop against the median."
        }
      />
      <StaleLine read={pageRead} what="the delivered rate" />

      {isLoading || !data ? (
        <div className="space-y-5" aria-label="Loading the delivered rate">
          <SkeletonRows count={1} row="h-[82px]" />
          <SkeletonRows count={8} row="h-[52px]" />
        </div>
      ) : (
        <>
          <NumberStrip columns={3} label="Delivered rate numbers">
            <NumberCell
              label="Median delivered rate"
              value={data.median_rate === null ? "Not enough shops" : `${data.median_rate}%`}
            />
            <NumberCell label="Shops flagged" value={formatCount(data.flagged)} alert={data.flagged > 0} />
            <NumberCell label={`Shops with ${formatCount(data.min_shipped_for_rate)}+ shipped`} value={formatCount(withRate)} />
          </NumberStrip>

          <div className="pastel-card p-0 overflow-hidden">
            {shops.length === 0 ? (
              <EmptyState icon={Truck} title="No shop shipped an order in these days" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm" data-testid="delivered-rate">
                  <thead>
                    <tr className="border-b border-[var(--card-border)]">
                      {["Shop", "Shipped", "Delivered", "Rate", `Stuck ${data.stuck_after_days}+ days`, "Why flagged", ""].map((h, i) => (
                        <th
                          key={h || "open"}
                          className={cn(TABLE_HEAD, i >= 1 && i <= 4 && "px-3 text-right")}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shops.map((s) => {
                      const low = s.flags.includes("far_below_median");
                      const stuck = s.flags.includes("stuck_parcels");
                      return (
                        <tr key={s.tenant_id} className="border-b border-[var(--card-border)] last:border-0 hover:bg-foreground/[0.02]">
                          <td className="px-4 py-3">
                            <ShopNameLink id={s.tenant_id} name={s.name} displayId={s.display_id} />
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">{formatCount(s.shipped)}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{formatCount(s.delivered)}</td>
                          <td className={`whitespace-nowrap px-3 py-3 text-right tabular-nums ${low ? "font-semibold text-[var(--ink-red)]" : ""}`}>
                            {s.rate === null ? <span className="text-foreground/70">too few</span> : `${s.rate.toFixed(1)}%`}
                          </td>
                          <td className={`px-3 py-3 text-right tabular-nums ${stuck ? "font-semibold text-[var(--ink-red)]" : ""}`}>
                            {formatCount(s.stuck)}
                          </td>
                          <td className="px-4 py-3">
                            {s.flags.length === 0 ? (
                              <span className="text-foreground/70">{s.plan === "internal" ? "Our own shop" : "none"}</span>
                            ) : (
                              <span className="flex flex-wrap gap-1">
                                {s.flags.map((f) => (
                                  <span key={f} className={CHIP}>
                                    {FLAG_WORDS[f](s.stuck)}
                                  </span>
                                ))}
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right">
                            <Link
                              href={`/merchants/${s.tenant_id}`}
                              className="inline-flex whitespace-nowrap rounded-lg border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-foreground/5"
                            >
                              Open shop
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="max-w-4xl text-[13px] text-foreground/70">
            Shops pay the delivered-order fee only when an order is marked delivered. Return and exchange orders are left out.
            Stuck means in transit over {formatCount(data.stuck_after_days)} days. Flagged rows are for a person to check;
            nothing happens on its own. Flag rules: rate under {Math.round(data.rules.farBelowMedianShare * 100)}% of the median
            {data.median_rate !== null && ` (under ${farBelowLine(data.median_rate)}% now)`}, or {formatCount(data.rules.stuckFlagMin)}+
            orders stuck. A rate needs {formatCount(data.rules.minShippedForRate)} shipped orders. Our own store is never flagged.
          </p>
        </>
      )}
    </div>
  );
}
