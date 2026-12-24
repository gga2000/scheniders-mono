"use client";

import { DeltaChip } from "@/components/shared/delta-chip";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { Sparkline } from "@/components/shared/sparkline";
import { formatCount } from "@/lib/format";
import type { DashboardV2Stats, KpiData } from "@/types/dashboard";

interface KpiGridV2Props {
  kpis: DashboardV2Stats["kpis"] | undefined;
}

type KpiKey = keyof DashboardV2Stats["kpis"];

/**
 * Two rows of three, grouped by window: this month's orders, shop sales and
 * our fees first, then shops, active rate and average order. Each label from
 * the API already names its window ("Orders, Nov").
 */
const ORDER: KpiKey[] = ["totalOrders", "totalRevenue", "mrr", "totalMerchants", "activeRate", "avgOrderValue"];

/** Shown while the numbers load, so the strip keeps its shape. */
const LOADING_LABELS: Record<KpiKey, string> = {
  totalOrders: "Orders, this month",
  totalRevenue: "Shop sales, this month",
  mrr: "Our fees, this month",
  totalMerchants: "Merchants",
  activeRate: "Active rate",
  avgOrderValue: "Avg order, 90 d",
};

function formatKpiValue(kpi: KpiData): string {
  return `${kpi.prefix ?? ""}${formatCount(kpi.value)}${kpi.suffix ?? ""}`;
}

/** What stands under a number: last month's for a month still going, or what it is out of. */
function kpiNote(key: KpiKey, kpi: KpiData, kpis: DashboardV2Stats["kpis"]): string | null {
  switch (key) {
    case "totalOrders":
    case "totalRevenue":
    case "mrr":
      return `last month: ${formatCount(kpi.previousValue)}`;
    case "activeRate":
      return `of ${formatCount(kpis.totalMerchants.value)} shops`;
    case "avgOrderValue":
      return "delivered orders";
    default:
      return null;
  }
}

export function KpiGridV2({ kpis }: KpiGridV2Props) {
  return (
    <NumberStrip columns={3} label="Platform numbers">
      {ORDER.map((key) => {
        const kpi = kpis?.[key];
        if (!kpi) return <NumberCell key={key} label={LOADING_LABELS[key]} value="..." />;
        return (
          <NumberCell key={key} label={kpi.label} value={formatKpiValue(kpi)} note={<>{kpis && kpiNote(key, kpi, kpis)}{" "}<DeltaChip deltaPct={kpi.deltaPct} /></>}>
            <div className="mt-2 text-foreground/70">
              <Sparkline data={kpi.sparkline} color="currentColor" height={20} />
            </div>
          </NumberCell>
        );
      })}
    </NumberStrip>
  );
}
