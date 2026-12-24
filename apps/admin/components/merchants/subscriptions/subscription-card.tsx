"use client";

import { Clock, Eye, Mail, MapPin, Package, Phone, Truck, UserRound, Users, Wallet, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Sparkline } from "@/components/shared/sparkline";
import { formatCount, formatDay } from "@/lib/format";
import { STATE_FACTS, type DeskShop } from "@/lib/subscription-desk";
import { planLabel } from "@/types/admin";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { ShopTray } from "./shop-actions";
import { cityName } from "@/lib/shop-city";
import { lastSeen, orderLines, ownerLine, setupLine, shopFacts, shortDay, storeLine, TEXT_TONE } from "./shop-facts";
import { StatePill, TONE } from "./state-pill";

const LABEL = "text-xs text-foreground/60";
const QUIET = "text-xs text-foreground/70";
/** The one quiet tag on the card: shop number, plan, staff member. */
const TAG = "rounded-md border border-transparent bg-foreground/[0.06] px-1.5 py-0.5 text-xs font-semibold text-foreground/80";
/** One line of a zone: every line is this tall, so the same fact sits at the same height on every card. */
const ROW = "flex h-5 min-w-0 items-center gap-1.5";
/** A line with two facts: on a narrow card the second drops under the first instead of printing over the orders. */
const PAIR = "h-auto min-h-5 flex-wrap @min-[1100px]:h-5 @min-[1100px]:flex-nowrap";

/** States with no clock running: the day the shop joined already says all there is. */
const NO_CLOCK: ReadonlySet<DeskShop["state"]> = new Set(["internal", "on_hold", "left"]);

function Divider() {
  return <div className="w-px shrink-0 self-stretch bg-[var(--card-border)]" aria-hidden="true" />;
}

/** An icon and its words on one line. The icons of a zone stand under each other. */
function Fact({ icon: Icon, className, children }: { icon: LucideIcon; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <Icon className="w-3.5 h-3.5 shrink-0 opacity-60" aria-hidden="true" />
      {children}
    </span>
  );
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
 * strip for the state, then five zones that start on one line and keep their
 * rows in the same place on every card: who the shop is, how to reach it and
 * how far it got, its orders, the money as the one big number, and the buttons
 * in a tray with the call line under them. Colour marks only what is wrong.
 */
export function SubscriptionCard({ shop, selected, onToggle }: Props) {
  const t = useT();
  const lang = useConsoleLang();
  const now = new Date();
  const facts = shopFacts(shop, now, lang);
  const who = ownerLine(shop, now, lang);
  const seen = lastSeen(shop, now, lang);
  const setup = setupLine(shop, lang);
  const orders = orderLines(shop, now, lang);
  const store = storeLine(shop, lang);
  const tone = STATE_FACTS[shop.state].tone;
  const clock = `${facts.clock.label} ${facts.clock.value}`;
  const paid = shop.paying_since
    ? t(`Paying since ${shortDay(shop.paying_since, now)}`, `يدفع من ${shortDay(shop.paying_since, now, lang)}`)
    : shop.fees_30d > 0
      ? t(`Fees paid ${formatCount(Math.round(shop.fees_30d))} IQD`, `دفع رسوم ${formatCount(Math.round(shop.fees_30d))} IQD`)
      : null;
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
          aria-label={t(`Select ${shop.name ?? shop.code}`, `حدّد ${shop.name ?? shop.code}`)}
          className="h-4 w-4 shrink-0 accent-violet-600"
        />
      </div>

      <div className="flex min-w-0 flex-1 items-start gap-3 py-4 pl-2 pr-4 @min-[1180px]:gap-4">
        {/* Who */}
        <div className="w-[196px] shrink-0 @min-[1100px]:w-[212px] @min-[1180px]:w-[240px]">
          <div className="flex items-center gap-2.5">
            <ShopMark shop={shop} />
            <div className="min-w-0">
              <h3 className="name-dir truncate text-left text-[17px] font-bold leading-tight text-foreground" title={shop.name ?? undefined}>
                {shop.name ?? t("Unnamed shop", "متجر بلا اسم")}
              </h3>
              <div className="mt-1 flex items-center gap-1.5">
                <span className={cn(TAG, "font-bold tabular-nums text-foreground")}>#{shop.code}</span>
                {shop.state !== "internal" && <span className={TAG}>{planLabel(shop.plan)}</span>}
              </div>
            </div>
          </div>
          <div className="mt-2.5 space-y-1">
            <StatePill state={shop.state} />
            {!NO_CLOCK.has(shop.state) && (
              <p className={cn(ROW, "text-xs font-semibold text-foreground")}>
                <Fact icon={Clock}>{clock}</Fact>
              </p>
            )}
            <p className={cn(ROW, QUIET, "tabular-nums")}>{t(`Joined ${formatDay(shop.created_at)}`, `انضم ${formatDay(shop.created_at, now, lang)}`)}</p>
          </div>
        </div>

        <Divider />

        {/* How to reach the shop, then how far it got */}
        <div className="min-w-0 flex-1">
          <div className="space-y-1">
            <p className={cn(ROW, PAIR, "gap-x-3 text-sm text-foreground")}>
              {shop.phone ? (
                <Fact icon={Phone} className="shrink-0 font-semibold tabular-nums">{shop.phone}</Fact>
              ) : (
                <Fact icon={Phone} className="text-xs text-foreground/70">{t("No phone", "ماكو رقم")}</Fact>
              )}
              {shop.city && (
                <Fact icon={MapPin}>
                  <span className="name-dir truncate" title={shop.city}>{cityName(shop.city, lang)}</span>
                </Fact>
              )}
            </p>
            <p className={cn(ROW, QUIET)}>
              <Fact icon={Mail}>
                {shop.email ? <span className="truncate" title={shop.email}>{shop.email}</span> : t("No email", "ماكو إيميل")}
              </Fact>
            </p>
          </div>
          <div className="mt-2.5 space-y-1">
            <p className={cn(ROW, PAIR, "gap-x-3 text-xs font-semibold text-foreground")}>
              <Fact icon={Package} className={cn("shrink-0", TEXT_TONE[setup.products.tone])}>{setup.products.text}</Fact>
              <Fact icon={Users} className="shrink-0">{setup.people}</Fact>
            </p>
            <p className={cn(ROW, PAIR, "text-xs font-semibold", TEXT_TONE[seen.tone])}>
              <Fact icon={Eye}><span>{seen.text}</span></Fact>
            </p>
            {shop.prime_linked && (
              <p className={cn(ROW, "text-xs font-semibold text-foreground")}>
                <Fact icon={Truck}>{t("Prime linked", "مربوط ببرايم")}</Fact>
              </p>
            )}
          </div>
        </div>

        {/* Orders */}
        <div className="w-[92px] shrink-0 @min-[1100px]:w-[108px]">
          <p className={cn(ROW, LABEL, lang === "ar" && "tracking-normal")}>{t("Orders 30d", "طلبات 30 يوم")}</p>
          <div className="flex h-8 items-center gap-2">
            <p className="text-xl font-bold tracking-tight tabular-nums text-foreground">{formatCount(shop.orders_30d)}</p>
            {/* A month with no order has no line to draw: flat, it reads as a rule under the 0. */}
            {shop.orders_30d > 0 && (
              <div className="min-w-0 flex-1">
                <Sparkline data={shop.order_sparkline} height={20} />
              </div>
            )}
          </div>
          <div className="mt-1 space-y-1">
            <p className={cn(ROW, "text-xs font-semibold", shop.last_order_at ? "text-foreground" : "font-normal text-foreground/70")}>
              <span className="truncate" title={orders.last}>{orders.last}</span>
            </p>
            <p className={cn(ROW, QUIET, "tabular-nums")}>
              <span className="truncate" title={t(`${orders.ever} since the shop opened`, `${orders.ever}، من فتح المتجر`)}>{orders.ever}</span>
            </p>
            {store && (
              <p className={cn(ROW, "text-xs font-semibold", TEXT_TONE[store.tone])}>
                <span className="truncate" title={store.full}>{store.short}</span>
              </p>
            )}
          </div>
        </div>

        {/* Money */}
        <div className="w-[152px] shrink-0 text-right">
          <p className={cn(ROW, LABEL, "justify-end", lang === "ar" && "tracking-normal")}>{facts.charge.label}</p>
          <p className="flex h-8 items-center justify-end text-xl font-bold tracking-tight tabular-nums text-foreground">{facts.charge.value}</p>
          <div className="mt-1 space-y-1">
            <p className={cn(ROW, "justify-end text-xs font-semibold tabular-nums text-foreground")}>
              <Fact icon={Wallet}><span className="name-dir">{t("Wallet", "المحفظة")} <bdi>{formatCount(Math.round(shop.wallet_iqd))}</bdi></span></Fact>
            </p>
            {facts.cover && (
              <p className={cn(ROW, "justify-end text-xs font-semibold", TEXT_TONE[facts.cover.tone])}>
                <span className="truncate" title={facts.cover.text}>{facts.cover.text}</span>
              </p>
            )}
            {facts.cover?.under && (
              <p className={cn(ROW, "justify-end text-xs font-semibold tabular-nums", TEXT_TONE[facts.cover.tone])}>
                <span className="truncate" title={facts.cover.under}>{facts.cover.under}</span>
              </p>
            )}
            {paid && (
              <p className={cn(ROW, QUIET, "justify-end tabular-nums")}>
                <span className="truncate" title={shop.paying_since ? t(`Paying since ${formatDay(shop.paying_since, now)}`, `يدفع من ${formatDay(shop.paying_since, now, lang)}`) : paid}>{paid}</span>
              </p>
            )}
          </div>
        </div>

        <Divider />

        {/* Whose shop it is on our side, and what to do */}
        <div className="flex w-[244px] shrink-0 flex-col items-end gap-2 @min-[1180px]:w-[272px]">
          <p className="flex max-w-full items-center gap-2">
            <span className={cn(LABEL, lang === "ar" && "tracking-normal")}>{t("Staff", "الموظف")}</span>
            <span
              className={cn(
                "inline-flex min-w-0 items-center gap-1.5",
                shop.owner_name
                  ? TAG
                  : "rounded-md border border-dashed border-amber-300 px-1.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-400/40 dark:text-amber-300",
              )}
            >
              <UserRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate" title={who.owner}>{who.owner}</span>
            </span>
          </p>
          <ShopTray shop={shop} callLine={who.call} />
        </div>
      </div>
    </article>
  );
}
