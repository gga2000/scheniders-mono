"use client";

import { Sparkline } from "@/components/shared/sparkline";
import { formatCount, formatDay } from "@/lib/format";
import { STATE_FACTS, type DeskShop } from "@/lib/subscription-desk";
import { planLabel } from "@/types/admin";
import { cn } from "@/lib/utils";
import { ShopActions } from "./shop-actions";
import { ownerLine, shopFacts, TEXT_TONE } from "./shop-facts";
import { StatePill, TONE } from "./state-pill";

const LABEL = "text-xs text-foreground/60";
const BAR_TONE = { red: "bg-red-500", amber: "bg-amber-500", green: "bg-emerald-500", plain: "bg-foreground/30" } as const;

interface Props {
  shop: DeskShop;
  selected: boolean;
  onToggle: (id: string) => void;
}

/**
 * One shop as a card, shaped like the merchant app's order card: a coloured
 * edge for the state, then who, when the money is due, whether the wallet
 * covers it, how busy the shop is, and what to do next.
 */
export function SubscriptionCard({ shop, selected, onToggle }: Props) {
  const facts = shopFacts(shop);
  const who = ownerLine(shop);
  const tone = STATE_FACTS[shop.state].tone;
  const where = [shop.city, shop.paying_since ? `paying since ${formatDay(shop.paying_since)}` : null].filter(Boolean).join(" · ") || "—";
  return (
    <article
      className={cn(
        "grid grid-cols-[1.3fr_1fr_1.1fr_1fr_1.2fr] rounded-2xl border border-[var(--card-border)] border-l-[6px] bg-[var(--card-bg)] overflow-hidden",
        TONE[tone].edge,
        selected && "ring-2 ring-violet-500",
      )}
    >
      <div className="p-4 flex gap-3 min-w-0">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggle(shop.id)}
          aria-label={`Select ${shop.name ?? shop.code}`}
          className="mt-1.5 h-4 w-4 shrink-0 accent-violet-600"
        />
        <div className="min-w-0">
          <h3 dir="auto" className="text-base font-bold text-foreground truncate text-left" title={shop.name ?? undefined}>
            {shop.name ?? "Unnamed shop"}
          </h3>
          <p className="mt-1 inline-block rounded-md bg-foreground/5 px-2 py-0.5 text-xs font-semibold text-foreground/80">#{shop.code}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatePill state={shop.state} />
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-foreground/5 text-foreground/80">
              {planLabel(shop.plan)}
            </span>
          </div>
          <p className={cn(LABEL, "mt-2 truncate")} title={where}>
            {where}
          </p>
        </div>
      </div>

      <div className="p-4 border-l border-[var(--card-border)]">
        <p className={LABEL}>{facts.clock.label}</p>
        <p className={cn("text-lg font-bold", TEXT_TONE[facts.clock.tone])}>{facts.clock.value}</p>
        <p className={cn(LABEL, "mt-2")}>{facts.charge.label}</p>
        <p className="text-sm font-semibold text-foreground">{facts.charge.value}</p>
      </div>

      <div className="p-4 border-l border-[var(--card-border)]">
        <p className={LABEL}>Wallet</p>
        <p className={cn("text-lg font-bold", TEXT_TONE[facts.cover?.tone ?? "plain"])}>{formatCount(Math.round(shop.wallet_iqd))} IQD</p>
        {facts.cover && (
          <>
            <p className={cn("text-sm font-semibold", TEXT_TONE[facts.cover.tone])}>{facts.cover.text}</p>
            <div className="mt-2 h-1.5 rounded-full bg-foreground/10" aria-hidden="true">
              <div className={cn("h-1.5 rounded-full", BAR_TONE[facts.cover.tone])} style={{ width: `${Math.max(2, facts.share * 100)}%` }} />
            </div>
          </>
        )}
      </div>

      <div className="p-4 border-l border-[var(--card-border)]">
        <p className={LABEL}>Orders, 30 days</p>
        <p className="text-lg font-bold text-foreground">{formatCount(shop.orders_30d)}</p>
        <Sparkline data={shop.order_sparkline} height={24} className="mt-1 w-24" />
        <p className={cn(LABEL, "mt-1")}>Paid us {formatCount(Math.round(shop.fees_30d))} IQD</p>
      </div>

      <div className="p-4 border-l border-[var(--card-border)]">
        <p className="text-xs font-semibold text-foreground/80">{who.owner}</p>
        <p className={LABEL}>{who.call}</p>
        <div className="mt-2 rounded-xl bg-foreground/5 p-2">
          <ShopActions shop={shop} />
        </div>
      </div>
    </article>
  );
}
