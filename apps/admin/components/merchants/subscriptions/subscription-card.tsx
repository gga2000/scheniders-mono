"use client";

import { Clock, Eye, Mail, MapPin, Package, Phone, Store, Truck, UserRound, Users, Wallet, type LucideIcon } from "lucide-react";
import { Sparkline } from "@/components/shared/sparkline";
import { formatCount, formatDay } from "@/lib/format";
import { STATE_FACTS, type DeskShop } from "@/lib/subscription-desk";
import { planLabel } from "@/types/admin";
import { cn } from "@/lib/utils";
import { ShopTray } from "./shop-actions";
import { lastSeen, orderLines, ownerLine, shopFacts, shopSignals, storeLine, TEXT_TONE, type SignalKind } from "./shop-facts";
import { StatePill, TONE } from "./state-pill";

const LABEL = "text-xs uppercase tracking-wider text-foreground/60";
const QUIET = "text-xs text-foreground/70";

const CHIP_TONE = {
  red: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-400/10 dark:text-rose-300 dark:border-rose-400/30",
  amber: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-400/10 dark:text-amber-300 dark:border-amber-400/30",
  green: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-300 dark:border-emerald-400/30",
  plain: "bg-foreground/[0.04] text-foreground/80 border-transparent",
} as const;

const SIGNAL_ICON: Readonly<Record<SignalKind, LucideIcon>> = {
  products: Package,
  people: Users,
  prime: Truck,
};

/** States with no clock running: the day the shop joined already says all there is. */
const NO_CLOCK: ReadonlySet<DeskShop["state"]> = new Set(["internal", "on_hold", "left"]);

function Chip({ icon: Icon, tone, children }: { icon: LucideIcon; tone: keyof typeof CHIP_TONE; children: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold whitespace-nowrap", CHIP_TONE[tone])}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

function Divider() {
  return <div className="h-20 w-px shrink-0 bg-[var(--card-border)]" aria-hidden="true" />;
}

/** The shop's logo, or its first letter on the state's colour when it has none. */
function ShopMark({ shop }: { shop: DeskShop }) {
  const tone = STATE_FACTS[shop.state].tone;
  if (shop.logo_url) {
    // Decoration beside the name, 44 px: drawn as a background so a logo of any size or shape is cropped to the tile.
    return (
      <span
        className="h-11 w-11 shrink-0 rounded-xl border border-[var(--card-border)] bg-cover bg-center"
        style={{ backgroundImage: `url(${JSON.stringify(shop.logo_url)})` }}
        aria-hidden="true"
      />
    );
  }
  return (
    <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold", TONE[tone].soft)} aria-hidden="true">
      {shop.name?.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

interface Props {
  shop: DeskShop;
  selected: boolean;
  onToggle: (id: string) => void;
}

/**
 * One shop as a card, laid out like the merchant app's order card: a coloured
 * strip for the state, who the shop is, how far it got and how to reach it,
 * its orders, the money as the one big number, and the buttons in a tray with
 * the call line under them.
 */
export function SubscriptionCard({ shop, selected, onToggle }: Props) {
  const facts = shopFacts(shop);
  const who = ownerLine(shop);
  const seen = lastSeen(shop);
  const orders = orderLines(shop);
  const store = storeLine(shop);
  const tone = STATE_FACTS[shop.state].tone;
  const clockTone = facts.clock.tone;
  return (
    <article
      className={cn(
        "@container flex items-stretch overflow-hidden rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
        selected && "ring-2 ring-violet-500",
      )}
    >
      <div className={cn("w-2.5 shrink-0", TONE[tone].strip)} aria-hidden="true" />
      <div className="flex items-center pl-3 pr-1">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggle(shop.id)}
          aria-label={`Select ${shop.name ?? shop.code}`}
          className="h-4 w-4 shrink-0 accent-violet-600"
        />
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-3 p-4 @min-[1180px]:gap-4">
        {/* Who */}
        <div className="w-[212px] shrink-0 space-y-2 @min-[1180px]:w-[240px]">
          <div className="flex items-center gap-2.5">
            <ShopMark shop={shop} />
            <div className="min-w-0">
              <h3 dir="auto" className="truncate text-left text-[17px] font-bold leading-tight text-foreground" title={shop.name ?? undefined}>
                {shop.name ?? "Unnamed shop"}
              </h3>
              <div className="mt-1 flex items-center gap-1.5">
                <span className="rounded-md border border-[var(--card-border)] px-1.5 py-0.5 text-xs font-bold tabular-nums text-foreground">#{shop.code}</span>
                {shop.state !== "internal" && (
                  <span className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 text-xs font-semibold text-foreground/80">{planLabel(shop.plan)}</span>
                )}
              </div>
            </div>
          </div>
          <StatePill state={shop.state} />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn(QUIET, "tabular-nums")}>Joined {formatDay(shop.created_at)}</span>
            {!NO_CLOCK.has(shop.state) && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
                  clockTone === "plain" ? "bg-foreground/[0.06] text-foreground/80" : cn("border", CHIP_TONE[clockTone]),
                )}
              >
                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                {facts.clock.label} {facts.clock.value}
              </span>
            )}
          </div>
        </div>

        <Divider />

        {/* How far the shop got, and how to reach it */}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {shopSignals(shop).map((signal) => (
              <Chip key={signal.kind} icon={SIGNAL_ICON[signal.kind]} tone={signal.tone}>
                {signal.text}
              </Chip>
            ))}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground">
            {shop.phone && (
              <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                <Phone className="w-3.5 h-3.5 shrink-0 text-foreground/50" aria-hidden="true" />
                {shop.phone}
              </span>
            )}
            {shop.city && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-foreground/50" aria-hidden="true" />
                <span dir="auto">{shop.city}</span>
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
            <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", TEXT_TONE[seen.tone])}>
              <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {seen.text}
            </span>
            {store && (
              <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", TEXT_TONE[store.tone])}>
                <Store className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {store.text}
              </span>
            )}
          </div>
          {shop.email && (
            <p className={cn(QUIET, "flex min-w-0 items-center gap-1.5")}>
              <Mail className="w-3.5 h-3.5 shrink-0 text-foreground/50" aria-hidden="true" />
              <span className="truncate" title={shop.email}>{shop.email}</span>
            </p>
          )}
        </div>

        {/* Orders */}
        <div className="w-[104px] shrink-0">
          <p className={LABEL}>Orders 30d</p>
          <p className="text-xl font-bold tabular-nums text-foreground">{formatCount(shop.orders_30d)}</p>
          <Sparkline data={shop.order_sparkline} height={20} />
          <p className={cn("truncate text-xs font-semibold", TEXT_TONE[orders.last.tone])} title={orders.last.text}>{orders.last.text}</p>
          <p className={cn(QUIET, "truncate tabular-nums")} title={`${orders.ever} since the shop opened`}>{orders.ever}</p>
        </div>

        {/* Money */}
        <div className="min-w-[132px] shrink-0 text-right">
          <p className={LABEL}>{facts.charge.label}</p>
          <p className="text-xl font-bold tracking-tight tabular-nums text-foreground">{facts.charge.value}</p>
          <div className="mt-1 flex justify-end">
            <Chip icon={Wallet} tone={facts.cover?.tone ?? "plain"}>
              {`Wallet ${formatCount(Math.round(shop.wallet_iqd))}`}
            </Chip>
          </div>
          {facts.cover && <p className={cn("mt-1 text-xs font-semibold", TEXT_TONE[facts.cover.tone])}>{facts.cover.text}</p>}
          {shop.paying_since ? (
            <p className={cn(QUIET, "tabular-nums")}>Paying since {formatDay(shop.paying_since)}</p>
          ) : (
            shop.fees_30d > 0 && <p className={cn(QUIET, "tabular-nums")}>Fees paid {formatCount(Math.round(shop.fees_30d))} IQD</p>
          )}
        </div>

        <Divider />

        {/* Whose shop it is, and what to do */}
        <div className="flex w-[244px] shrink-0 flex-col items-end gap-2 @min-[1180px]:w-[272px]">
          <span
            className={cn(
              "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
              shop.owner_name
                ? "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-300"
                : "border-dashed border-amber-300 text-amber-800 dark:border-amber-400/40 dark:text-amber-300",
            )}
          >
            <UserRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate" title={who.owner}>{who.owner}</span>
          </span>
          <ShopTray shop={shop} callLine={who.call} />
        </div>
      </div>
    </article>
  );
}
