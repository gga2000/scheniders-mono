"use client";

import { useState, useMemo } from "react";
import { MapPin } from "lucide-react";
import {
  IRAQ_GOVERNORATE_PATHS,
  IRAQ_MAP_WIDTH,
  IRAQ_MAP_HEIGHT,
} from "@scheniders/shared/iraq-map-paths";
import { resolveGovernorate } from "@scheniders/shared";
import type { GeoDistribution, GeoStats } from "@/types/dashboard";
import { formatCount, formatIQD } from "@/lib/format";

interface IraqHeatmapProps {
  geoStats: GeoDistribution | undefined;
}

type ViewMode = "orders" | "revenue";

/**
 * Quiet to busy, from the card's own grey up to `--map-hot` (set on the card
 * per theme), so a quiet province is the faint one in dark mode too.
 */
const HEAT_SHARES = [0, 16, 30, 46, 62, 80, 100] as const;
const HEAT_SCALE = HEAT_SHARES.map((share) => `color-mix(in srgb, var(--map-hot) ${share}%, var(--map-quiet))`);
const HOT = {
  orders: "[--map-hot:#2563eb] dark:[--map-hot:#60a5fa]",
  revenue: "[--map-hot:#059669] dark:[--map-hot:#34d399]",
} as const;

function getHeatColor(count: number, max: number, scale: string[]): string {
  if (count === 0) return scale[0];
  if (max <= 0) return scale[1];
  const logRatio = Math.log(count + 1) / Math.log(max + 1);
  const idx = Math.min(
    Math.ceil(logRatio * (scale.length - 2)),
    scale.length - 2,
  );
  return scale[idx + 1];
}


function Skeleton() {
  return (
    <div className="flex items-center justify-center py-12">
      <div className="w-48 h-56 rounded-xl bg-gray-200/30 animate-pulse" />
    </div>
  );
}

export function IraqHeatmap({ geoStats: geo }: IraqHeatmapProps) {
  const geoStats = geo?.governorates;
  const unknown = geo?.unknown;
  const [view, setView] = useState<ViewMode>("orders");
  const [tooltip, setTooltip] = useState<{
    name: string;
    orders: number;
    revenue: number;
    x: number;
    y: number;
  } | null>(null);

  // Build lookup from governorate code to stats
  const statsMap = useMemo(() => {
    const map = new Map<string, GeoStats>();
    if (geoStats) {
      for (const s of geoStats) {
        map.set(s.governorateCode, s);
      }
    }
    return map;
  }, [geoStats]);

  // Compute max for color scaling
  const maxOrders = useMemo(
    () =>
      geoStats
        ? Math.max(...geoStats.map((g) => g.orderCount), 0)
        : 0,
    [geoStats],
  );
  const maxRevenue = useMemo(
    () =>
      geoStats
        ? Math.max(...geoStats.map((g) => g.revenue), 0)
        : 0,
    [geoStats],
  );

  const maxVal = view === "orders" ? maxOrders : maxRevenue;

  return (
    <div className={`pastel-card p-5 [--map-quiet:#f1f5f9] dark:[--map-quiet:#2b2f36] ${HOT[view]}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[var(--pastel-blue)]/40 flex items-center justify-center">
            <MapPin className="w-4 h-4 text-[var(--ink-blue)]" />
          </div>
          <h3 className="font-bold text-foreground text-sm">
            Geographic distribution, last 90 days
          </h3>
        </div>
        {/* View toggle */}
        <div className="flex items-center gap-1 bg-[var(--background)] rounded-xl p-1 border border-[var(--card-border)]">
          {(["orders", "revenue"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                view === v
                  ? "bg-[var(--card-bg)] text-foreground shadow-sm"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              {v === "revenue" ? "Shop sales" : "Orders"}
            </button>
          ))}
        </div>
      </div>

      {!geoStats ? (
        <Skeleton />
      ) : (
        <>
          {/* SVG Map */}
          <div className="relative flex justify-center">
            <svg
              viewBox={`0 0 ${IRAQ_MAP_WIDTH} ${IRAQ_MAP_HEIGHT}`}
              className="w-full max-w-[360px] h-auto"
              style={{ maxHeight: 340 }}
            >
              {IRAQ_GOVERNORATE_PATHS.map((gov) => {
                const stats = statsMap.get(gov.code);
                const val =
                  view === "orders"
                    ? (stats?.orderCount ?? 0)
                    : (stats?.revenue ?? 0);
                const fill = getHeatColor(val, maxVal, HEAT_SCALE);

                return (
                  <g key={gov.code}>
                    <path
                      d={gov.d}
                      fill={fill}
                      stroke="#94a3b8"
                      strokeWidth={0.8}
                      className="transition-colors duration-200 cursor-pointer hover:opacity-80"
                      onMouseEnter={(e) => {
                        const rect = (
                          e.currentTarget as SVGPathElement
                        ).getBoundingClientRect();
                        setTooltip({
                          name: resolveGovernorate(gov.code)?.name_en ?? gov.code,
                          orders: stats?.orderCount ?? 0,
                          revenue: stats?.revenue ?? 0,
                          x: rect.left + rect.width / 2,
                          y: rect.top,
                        });
                      }}
                      onMouseLeave={() => setTooltip(null)}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Tooltip */}
            {tooltip && (
              <div
                className="fixed z-50 pointer-events-none bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg shadow-lg px-3 py-2 text-xs"
                style={{
                  left: tooltip.x,
                  top: tooltip.y - 8,
                  transform: "translate(-50%, -100%)",
                }}
              >
                <p className="font-bold text-foreground mb-0.5">
                  {tooltip.name}
                </p>
                <p className="text-foreground/70">
                  Orders:{" "}
                  <span className="font-semibold text-foreground">
                    {formatCount(tooltip.orders)}
                  </span>
                </p>
                <p className="text-foreground/70">
                  Shop sales:{" "}
                  <span className="font-semibold text-foreground">
                    {formatIQD(tooltip.revenue)}
                  </span>
                </p>
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="flex items-center justify-center gap-1 mt-3">
            <span className="text-xs text-foreground/70">Less</span>
            {HEAT_SCALE.map((color, i) => (
              <div
                key={i}
                className="w-5 h-3 rounded-sm"
                style={{ backgroundColor: color }}
              />
            ))}
            <span className="text-xs text-foreground/70">More</span>
          </div>
          {/* Orders the map cannot place are counted here, not left out. */}
          {unknown && (unknown.orderCount > 0 || unknown.revenue > 0) && (
            <p className="text-xs text-foreground/70 text-center mt-2 tabular-nums">
              Unknown city: {formatCount(unknown.orderCount)} {unknown.orderCount === 1 ? "order" : "orders"},{" "}
              {formatIQD(unknown.revenue)} shop sales
            </p>
          )}
        </>
      )}
    </div>
  );
}
