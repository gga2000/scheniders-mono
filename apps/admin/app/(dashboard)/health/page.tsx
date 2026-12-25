"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  AlertTriangle,
  Wallet,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { EmptyState, PageHead, SkeletonRows, TABLE_HEAD } from "@/components/shared/kit";
import { RiskCallList } from "@/components/health/risk-call-list";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { ShopNameLink } from "@/components/shared/shop-name-link";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { SHOPS_AR, countAr, formatCount, formatIQD } from "@/lib/format";
import { shopFormHref } from "@/lib/shop-actions";
import { shopsAtRiskLine } from "@/lib/merchant-health";
import { useCan } from "@/hooks/use-admin-auth";
import { cn } from "@/lib/utils";
import { adminFetch } from "@/lib/admin-fetch";
import { ConsoleLangProvider, useConsoleLang, useMerchantsLang, useT } from "@/lib/console-lang";
import { HEALTH_KEY, type ShopAtRisk } from "@/lib/shops-at-risk";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PlatformHealth {
  totalTenants: number;
  activeTenants: number;
  trialTenants: number;
  suspendedTenants: number;
  ordersLast24h: number;
}

interface LowBalanceWallet {
  tenant_id: string;
  business_name: string;
  balance_iqd: number;
  threshold_iqd: number;
}

interface TenantGrowth {
  thisMonth: number;
  lastMonth: number;
}

interface HealthData {
  platformHealth: PlatformHealth;
  riskIndicators: ShopAtRisk[];
  lowBalanceWallets: LowBalanceWallet[];
  tenantGrowth: TenantGrowth;
}

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

async function fetchHealth(): Promise<HealthData> {
  const res = okOrLoadFailure(await adminFetch("/api/health"), "the health numbers");
  return res.json();
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * Shops at risk, in Arabic by default as its sister pages are, with the
 * Merchants page's switch and the same kept choice. Left to right in both.
 */
export default function HealthPage() {
  const [lang, setLang] = useMerchantsLang();
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <HealthView langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />} />
      </div>
    </ConsoleLangProvider>
  );
}

function HealthView({ langSwitch }: { langSwitch: ReactNode }) {
  const t = useT();
  const lang = useConsoleLang();
  const canTopUp = useCan()("top_up_wallet");
  const pageRead = useQuery<HealthData>({
    queryKey: HEALTH_KEY,
    queryFn: fetchHealth,
    staleTime: 30_000,
    refetchInterval: pollEvery(60_000),
  });
  const { data, isLoading, isError, error, refetch, isFetching } = pageRead;

  if (isError && !data) {
    return (
      <div className="p-4 md:p-6 space-y-6">
        <PageHead title={t("Shops at risk", "متاجر بخطر")}>{langSwitch}</PageHead>
        <LoadError what={t("the health numbers", "أرقام صحة المتاجر")} error={error} onRetry={() => refetch()} retrying={isFetching} />
      </div>
    );
  }

  const health = data?.platformHealth;
  const riskIndicators = data?.riskIndicators ?? [];
  const lowBalanceWallets = data?.lowBalanceWallets ?? [];
  const growth = data?.tenantGrowth;

  const hasIssues =
    riskIndicators.length > 0 || lowBalanceWallets.length > 0;

  const activePercent =
    health && health.totalTenants > 0
      ? Math.round((health.activeTenants / health.totalTenants) * 100)
      : 0;

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <PageHead title={t("Shops at risk", "متاجر بخطر")}>{langSwitch}</PageHead>
      <StaleLine read={pageRead} what={t("the health numbers", "أرقام صحة المتاجر")} />

      {/* Platform Status Bar. While the read runs, a neutral bar of the same
          height holds its place, so the numbers under it do not drop 70 px when
          it lands (round 19). */}
      {isLoading ? (
        <div
          role="status"
          className="rounded-2xl px-4 py-3 flex items-center gap-3 text-sm font-semibold border border-[var(--card-border)] text-foreground/70"
        >
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
          {t("Checking shops...", "دا نشيّك المتاجر...")}
        </div>
      ) : !hasIssues && !health?.totalTenants ? null : (
        <div
          className={`rounded-2xl px-4 py-3 flex items-center gap-3 text-sm font-semibold ${
            hasIssues
              ? "bg-amber-500/5 border border-amber-200 text-[var(--ink-amber)]"
              : "bg-green-500/5 border border-green-200 text-[var(--ink-green)]"
          }`}
        >
          {hasIssues ? (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <p>{shopsAtRiskLine(riskIndicators, lowBalanceWallets, lang)}</p>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <p>{t("No shop needs a look right now", "ماكو متجر يحتاج نظرة هسه")}</p>
            </>
          )}
        </div>
      )}

      {/* Headline numbers, each naming its window (board v6: one surface). */}
      <NumberStrip columns={4} label={t("Shop health numbers", "أرقام صحة المتاجر")}>
        <NumberCell
          label={t("Active shops, now", "متاجر فعّالة، هسه")}
          value={health ? formatCount(health.activeTenants) : "..."}
          note={health ? t(`${activePercent}% of ${formatCount(health.totalTenants)} shops`, `${activePercent}% من ${countAr(health.totalTenants, SHOPS_AR)}`) : "..."}
        />
        <NumberCell label={t("Orders, last 24 hours", "الطلبات، آخر 24 ساعة")} value={health ? formatCount(health.ordersLast24h) : "..."} />
        <NumberCell
          label={t("Shops at risk, now", "متاجر بخطر، هسه")}
          value={data ? formatCount(riskIndicators.length) : "..."}
          alert={riskIndicators.length > 0}
        />
        <NumberCell
          label={t("New shops, this month", "متاجر جديدة، هذا الشهر")}
          value={growth ? formatCount(growth.thisMonth) : "..."}
          note={growth ? t(`${formatCount(growth.lastMonth)} last month`, `${formatCount(growth.lastMonth)} الشهر الفات`) : "..."}
        />
      </NumberStrip>

      {/* The call list */}
      {isLoading ? <SkeletonRows count={5} row="h-[76px]" /> : <RiskCallList shops={riskIndicators} />}

      {/* Low Balance Wallets */}
      <div className="pastel-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--card-border)] flex items-center gap-2">
          <Wallet className="w-4 h-4 text-foreground/70" />
          <h2 className="text-[15px] font-semibold text-foreground">
            {t("Wallets under their alert amount", "محافظ تحت حد التنبيه")}
          </h2>
          {!isLoading && (
            <span className="name-dir ml-auto text-xs text-foreground/70">
              {lang === "ar"
                ? countAr(lowBalanceWallets.length, { one: "محفظة", two: "محفظتين", few: "محافظ" })
                : `${formatCount(lowBalanceWallets.length)} wallet${lowBalanceWallets.length !== 1 ? "s" : ""}`}
            </span>
          )}
        </div>

        {isLoading ? (
          <SkeletonRows count={4} className="p-4" />
        ) : lowBalanceWallets.length === 0 ? (
          <EmptyState icon={CheckCircle2} title={t("No wallet is under its alert amount", "ماكو محفظة تحت حد التنبيه")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--card-border)]">
                  <th className={TABLE_HEAD}>
                    {t("Shop", "المتجر")}
                  </th>
                  <th className={cn(TABLE_HEAD, "text-right")}>
                    {t("Balance", "الرصيد")}
                  </th>
                  <th className={cn(TABLE_HEAD, "text-right")}>
                    {t("Alert amount", "حد التنبيه")}
                  </th>
                  <th className={cn(TABLE_HEAD, "text-right")}>
                    {t("Short by", "الناقص")}
                  </th>
                  {/* The shop page's Add money form exists only for a login that may top up. */}
                  {canTopUp && (
                    <th className={TABLE_HEAD}>
                      <span className="sr-only">{t("Add money", "ضيف فلوس")}</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {lowBalanceWallets.map((w) => {
                  const deficit = w.threshold_iqd - w.balance_iqd;
                  return (
                    <tr
                      key={w.tenant_id}
                      className="border-b border-[var(--card-border)] last:border-0 hover:bg-foreground/[0.02] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <ShopNameLink id={w.tenant_id} name={w.business_name} displayId={null} />
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {formatIQD(w.balance_iqd)}
                      </td>
                      <td className="px-4 py-3 text-right text-foreground/70 tabular-nums">
                        {formatIQD(w.threshold_iqd)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[var(--ink-red)] tabular-nums">
                        {formatIQD(deficit)}
                      </td>
                      {canTopUp && (
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={shopFormHref(w.tenant_id, "money")}
                            className="inline-flex items-center gap-1 whitespace-nowrap px-3 py-1.5 rounded-xl bg-[var(--card-bg)] hover:bg-foreground/5 text-foreground text-xs font-semibold transition-colors border border-[var(--card-border)]"
                          >
                            <Wallet className="w-3 h-3" />
                            {t("Add money", "ضيف فلوس")}
                          </Link>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
