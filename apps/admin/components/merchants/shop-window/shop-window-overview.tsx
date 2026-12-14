"use client";

import { Activity, Minus, Plus, RefreshCw, ShoppingBag, Wallet } from "lucide-react";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import type { DeskShop } from "@/lib/subscription-desk";
import { formatCount, formatDay, formatIQD, formatUntilDay, formatWhen } from "@/lib/format";
import { effectiveStatus } from "@/lib/effective-status";
import { healthBand } from "@/lib/merchant-health";
import { cn } from "@/lib/utils";
import { planLabel } from "@/types/admin";
import { SectionTitle } from "./section-title";
import { coverShare, shortFor } from "./shop-verdict";
import { SW_BTN, SW_CARD, SW_LABEL, SW_ROW, SW_VALUE } from "./ui";

const CARD = cn(SW_CARD, "px-[18px] py-3.5");

/** What the shop is for its trial and money rules: a paused trial is still a trial (lib/effective-status). */
function moneyStatus(data: MerchantDetail): string {
  return effectiveStatus(data.tenant.status, data.tenant.restrictions);
}

const isOnTrial = (data: MerchantDetail) => moneyStatus(data) === "trial";

/** When the next charge falls: the trial's end for a shop on trial, else the month's end. */
function chargeDay(data: MerchantDetail): string | null {
  return isOnTrial(data) ? data.tenant.trial_ends_at : (data.subscription?.current_period_end ?? null);
}

/** Whether a next charge exists at all: not for our own shops, the demo store, or a stopped shop. */
function isCharged(data: MerchantDetail): boolean {
  const { tenant } = data;
  if (tenant.plan === "internal" || tenant.is_demo) return false;
  return ["trial", "active"].includes(moneyStatus(data));
}

function MoneyCard({ data }: { data: MerchantDetail }) {
  const wallet = data.wallet?.balance_iqd ?? 0;
  const price = isCharged(data) ? (data.billingLock?.price_iqd ?? 0) : 0;
  const short = shortFor(wallet, price);
  const share = coverShare(wallet, price);
  const day = chargeDay(data);
  return (
    <section className={CARD} aria-label="Money" data-testid="shop-window-money">
      <SectionTitle icon={Wallet} tint="money">Money</SectionTitle>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[28px] font-bold leading-none tabular-nums text-foreground">
            {formatCount(Math.round(wallet))}
            <span className="ml-1 text-[13px] font-semibold text-foreground/70">IQD</span>
          </p>
          <p className="mt-1.5 text-[13px] text-foreground/70">in the wallet</p>
        </div>
        {price > 0 && (
          <p className={cn("text-right text-[13px] font-semibold tabular-nums", short > 0 ? "text-[var(--ink-amber)]" : "text-[var(--ink-green)]")}>
            {short > 0 ? `Short by ${formatIQD(short)}` : "Covers the next charge"}
          </p>
        )}
      </div>
      {price > 0 ? (
        <>
          <div
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/[0.08]"
            role="img"
            aria-label={`The wallet covers ${Math.round(share * 100)}% of the next charge`}
          >
            <div
              className={cn("h-full rounded-full", short > 0 ? "bg-amber-500" : "bg-emerald-600")}
              style={{ width: `${Math.round(share * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-[13px] text-foreground/70 tabular-nums">
            Next charge <span className="font-semibold text-foreground">{formatIQD(price)}</span>
            {day && ` · ${formatDay(day)}`}
          </p>
        </>
      ) : (
        <p className="mt-3 text-[13px] text-foreground/70">Nothing is charged to this shop now.</p>
      )}
    </section>
  );
}

function SubscriptionMiniCard({ data, onRenewal, waiting }: { data: MerchantDetail; onRenewal: () => void; waiting: boolean }) {
  const { tenant, subscription, paidPlan } = data;
  const onTrial = isOnTrial(data);
  const day = chargeDay(data);
  const price = data.planLimits?.base_price_iqd ?? null;
  const charged = isCharged(data);
  return (
    <section className={CARD} aria-label="Subscription" data-testid="shop-window-subscription">
      <SectionTitle icon={RefreshCw} tint="subscription">Subscription</SectionTitle>
      <div className={SW_ROW}>
        <span className={SW_LABEL}>Plan</span>
        <span className={SW_VALUE}>
          {planLabel(tenant.plan)}
          {price !== null && price > 0 && <span className="font-normal text-foreground/70"> · {formatIQD(price)} a month</span>}
        </span>
      </div>
      {charged && day && (
        <div className={SW_ROW}>
          <span className={SW_LABEL}>{onTrial ? "Trial ends" : "Month ends"}</span>
          <span className={SW_VALUE}>
            {formatDay(day)}
            <span className="font-normal text-foreground/70"> · {formatUntilDay(day)}</span>
          </span>
        </div>
      )}
      {charged && subscription && (
        <div className={SW_ROW}>
          <span className={SW_LABEL}>Renewal</span>
          <span className="flex items-center gap-2">
            <span className={cn(SW_VALUE, subscription.auto_renew === false && "text-[var(--ink-violet)]")}>
              {subscription.auto_renew === false ? "Off" : "On"}
            </span>
            <button type="button" onClick={onRenewal} disabled={waiting} className={cn(SW_BTN, "h-7 rounded-lg px-2.5")}>
              Change
            </button>
          </span>
        </div>
      )}
      <div className={SW_ROW}>
        <span className={SW_LABEL}>Paying since</span>
        <span className={SW_VALUE}>{paidPlan.first_paid_at ? formatDay(paidPlan.first_paid_at) : "No plan charge yet"}</span>
      </div>
    </section>
  );
}

/** The last days of orders as one line; drawn only when there are at least two days to join. */
function Sparkline({ days }: { days: readonly number[] }) {
  if (days.length < 2) return null;
  const top = Math.max(...days, 1);
  const step = 100 / (days.length - 1);
  const points = days.map((n, i) => `${(i * step).toFixed(1)},${(26 - (n / top) * 22).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="h-9 w-32 shrink-0 text-teal-600 dark:text-teal-300" aria-hidden>
      <polygon points={`0,28 ${points} 100,28`} fill="currentColor" opacity="0.12" />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function OrdersCard({ data, desk }: { data: MerchantDetail; desk: DeskShop | null }) {
  return (
    <section className={CARD} aria-label="Orders" data-testid="shop-window-orders">
      <SectionTitle icon={ShoppingBag} tint="orders">Orders</SectionTitle>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[28px] font-bold leading-none tabular-nums text-foreground">
            {formatCount(desk ? desk.orders_30d : data.orderCount)}
          </p>
          <p className="mt-1.5 text-[13px] text-foreground/70 tabular-nums">
            {desk ? `in 30 days · ${formatCount(data.orderCount)} all time` : "all time"}
          </p>
        </div>
        {desk && <Sparkline days={desk.order_sparkline} />}
      </div>
      {desk && (
        <div className="mt-2">
          <div className={SW_ROW}>
            <span className={SW_LABEL}>Last order</span>
            <span className={SW_VALUE}>{desk.last_order_at ? formatWhen(desk.last_order_at) : "None yet"}</span>
          </div>
          <div className={SW_ROW}>
            <span className={SW_LABEL}>Our fees, 30 days</span>
            <span className={SW_VALUE}>{formatIQD(desk.fees_30d)}</span>
          </div>
        </div>
      )}
    </section>
  );
}

const BAND_RING = { healthy: "text-emerald-600", warning: "text-amber-500", at_risk: "text-rose-600" } as const;

function HealthCard({ data }: { data: MerchantDetail }) {
  const score = Math.round(data.tenant.staff_health_score);
  const parts = data.tenant.staff_health_parts;
  const ring = BAND_RING[healthBand(score)];
  const lines: Array<{ label: string; value: number }> = [
    { label: "Status", value: parts.status },
    { label: "Wallet", value: parts.wallet },
    { label: "Orders", value: parts.orders },
  ];
  const around = 2 * Math.PI * 34;
  return (
    <section className={CARD} aria-label="Health" data-testid="shop-window-health">
      <SectionTitle icon={Activity} tint="health">Health</SectionTitle>
      <div className="flex items-center gap-5">
        <div className="relative h-[84px] w-[84px] shrink-0" role="img" aria-label={`Health score ${score} of 100`}>
          <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
            <circle cx="40" cy="40" r="34" fill="none" strokeWidth="6" className="stroke-foreground/[0.08]" />
            <circle
              cx="40"
              cy="40"
              r="34"
              fill="none"
              strokeWidth="6"
              strokeLinecap="round"
              stroke="currentColor"
              className={ring}
              strokeDasharray={`${(Math.max(0, Math.min(100, score)) / 100) * around} ${around}`}
            />
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[21px] font-bold leading-none tabular-nums text-foreground">{score}</span>
            <span className="mt-0.5 text-[13px] text-foreground/70">of 100</span>
          </span>
        </div>
        <ul className="min-w-0 flex-1 space-y-1.5">
          {lines.map((part) => (
            <li key={part.label} className="flex items-center gap-2 text-[13px]">
              <span
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-md",
                  part.value > 0
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
                    : part.value < 0
                      ? "bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300"
                      : "bg-foreground/[0.06] text-foreground/70",
                )}
              >
                {part.value > 0 ? <Plus className="h-3 w-3" aria-hidden /> : <Minus className="h-3 w-3" aria-hidden />}
              </span>
              <span className="font-medium text-foreground">{part.label}</span>
              <span className="ml-auto tabular-nums text-foreground/70">
                {part.value > 0 ? `+${part.value}` : part.value}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The four cards of the window's first tab: money, subscription, orders, health. */
export function ShopWindowOverview({
  data,
  desk,
  onRenewal,
  waiting,
}: {
  data: MerchantDetail;
  desk: DeskShop | null;
  onRenewal: () => void;
  waiting: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <MoneyCard data={data} />
      <SubscriptionMiniCard data={data} onRenewal={onRenewal} waiting={waiting} />
      <OrdersCard data={data} desk={desk} />
      <HealthCard data={data} />
    </div>
  );
}
