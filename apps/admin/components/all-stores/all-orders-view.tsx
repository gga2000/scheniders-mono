"use client";

import { ArrowUp, ChevronDown, Inbox, Loader2, MapPin, Store } from "lucide-react";
import type { ReactNode } from "react";
import {
  CountUp,
  EmptyState,
  HeroCell,
  HeroStrip,
  HourBars,
  LiveDot,
  MeterRow,
  PageHead,
  Panel,
  Segmented,
} from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { useConsoleLang, useT } from "@/lib/console-lang";
import {
  GROUP_META,
  ORDER_GROUPS,
  RANGES,
  RANGE_WORDS,
  changeWords,
  governorateName,
  type OrderChip,
  type OrdersStrip,
  type StoreShopOption,
  type StreamOrder,
} from "@/lib/all-stores";
import type { OrderFilters } from "@/hooks/use-all-stores";
import { formatCount, formatIQD } from "@/lib/format";
import { cn } from "@/lib/utils";
import { IraqOrdersMap } from "./iraq-orders-map";
import { OrderStreamCard } from "./order-stream-card";
import { FilterChip, FilterSelect, SearchBox, ShopBadge, governorateOptions } from "./parts";

export interface AllOrdersViewProps {
  filters: OrderFilters;
  onFilters: (next: OrderFilters) => void;
  /** The numbers over the stream; undefined while they load. */
  strip: OrdersStrip | undefined;
  stripError: unknown;
  onRetryStrip: () => void;
  shops: readonly StoreShopOption[];
  /** The person's list; null while the first page loads. */
  orders: readonly StreamOrder[] | null;
  ordersError: unknown;
  onRetryOrders: () => void;
  fresh: number;
  /** More came in than one page: taking them in starts again from the top. */
  gap: boolean;
  onShowFresh: () => void;
  arrived: ReadonlySet<string>;
  hasMore: boolean;
  olderLoading: boolean;
  olderFailed: boolean;
  onLoadOlder: () => void;
  revealed: Readonly<Record<string, readonly string[]>>;
  revealing: string | null;
  onReveal: (orderId: string) => void;
  onOpenPerson: (key: string) => void;
  now: Date;
  /** The language switch, at the top right. */
  langSwitch?: ReactNode;
}

/**
 * «كل الطلبات» (build plan package 5, idea 31, screen 5): every shop's orders
 * pouring in, like a shop's own Orders page with the shop on every card.
 * Top: one dark band that answers "how is today going". Then the status
 * chips with counts, the stream, and at the side the busiest shops and a map
 * of where orders go. Read only.
 */
export function AllOrdersView(props: AllOrdersViewProps) {
  const { filters, onFilters, strip, shops } = props;
  const t = useT();
  const lang = useConsoleLang();
  const set = (patch: Partial<OrderFilters>) => onFilters({ ...filters, ...patch });
  const groups = strip?.range.groups;

  return (
    <div className="space-y-5">
      <PageHead
        title={t("All orders", "كل الطلبات")}
        note={
          <span className="inline-flex items-center gap-2">
            <LiveDot />
            <span className="name-dir">
              {t("Every shop, live. New orders are checked every 15 seconds.", "كل المتاجر، مباشر. نشيك على الطلبات الجديدة كل 15 ثانية.")}
            </span>
          </span>
        }
      >
        <Segmented
          label={t("Time", "الوقت")}
          value={filters.range}
          onChange={(range) => set({ range })}
          options={RANGES.map((r) => ({ value: r, label: lang === "ar" ? RANGE_WORDS[r].ar : RANGE_WORDS[r].en }))}
        />
        {props.langSwitch}
      </PageHead>

      <TodayBand strip={strip} error={props.stripError} onRetry={props.onRetryStrip} />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox
          value={filters.q}
          onChange={(q) => set({ q })}
          label={t("Search orders", "دوّر بالطلبات")}
          placeholder={t("Name, phone (4+ digits) or order number", "اسم، رقم تلفون (4 أرقام أو أكثر) أو رقم الطلب")}
          clearLabel={t("Clear the search", "امسح البحث")}
        />
        <FilterSelect label={t("Shop", "المتجر")} value={filters.shop ?? ""} onChange={(v) => set({ shop: v || null })}>
          <option value="">{t("Every shop", "كل المتاجر")}</option>
          {shops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name ?? "—"} {s.code ? `#${s.code}` : ""}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label={t("Governorate", "المحافظة")} value={filters.gov ?? ""} onChange={(v) => set({ gov: v || null })}>
          <option value="">{t("Every governorate", "كل المحافظات")}</option>
          {governorateOptions(lang).map((g) => (
            <option key={g.code} value={g.code}>
              {g.name}
            </option>
          ))}
        </FilterSelect>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Status", "الحالة")}>
        <FilterChip
          label={t("All", "الكل")}
          count={groups ? groups.all : null}
          tone="grey"
          picked={filters.group === null}
          onClick={() => set({ group: null })}
        />
        {([...ORDER_GROUPS, "returns"] as const).map((chip: OrderChip) => {
          const count = groups ? groups[chip] : null;
          // A chip with nothing in it stays away unless it is the one picked.
          if (count === 0 && filters.group !== chip) return null;
          return (
            <FilterChip
              key={chip}
              label={lang === "ar" ? GROUP_META[chip].ar : GROUP_META[chip].en}
              count={count}
              tone={GROUP_META[chip].tone}
              picked={filters.group === chip}
              onClick={() => set({ group: filters.group === chip ? null : chip })}
            />
          );
        })}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_340px]">
        <Stream {...props} />
        <aside className="space-y-5 lg:sticky lg:top-4">
          <Panel title={filters.range === "today" ? t("Busiest shops today", "أكثر المتاجر طلبات اليوم") : t("Busiest shops", "أكثر المتاجر طلبات")}
            aside={<Store className="h-4 w-4 text-foreground/50" aria-hidden="true" />}>
            {strip ? (
              strip.range.top_shops.length > 0 ? (
                strip.range.top_shops.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="block w-full rounded-lg text-left hover:bg-foreground/[0.03]"
                    onClick={() => set({ shop: filters.shop === s.id ? null : s.id })}
                    aria-pressed={filters.shop === s.id}
                  >
                    <MeterRow
                      label={<ShopBadge shop={s} size="xs" showCode={false} className="w-full" />}
                      value={s.orders}
                      max={strip.range.top_shops[0]?.orders ?? 1}
                      shown={formatCount(s.orders)}
                      tone={filters.shop === s.id ? "green" : "grey"}
                    />
                  </button>
                ))
              ) : (
                <p className="py-3 text-[13px] text-foreground/60">{t("No orders in this time yet.", "بعد ماكو طلبات بهالوقت.")}</p>
              )
            ) : props.stripError ? (
              <RailFailed />
            ) : (
              <RailSkeleton rows={4} />
            )}
          </Panel>
          <Panel title={t("Where orders go", "وين تروح الطلبات")} aside={<MapPin className="h-4 w-4 text-foreground/50" aria-hidden="true" />}>
            {strip ? (
              <>
                <IraqOrdersMap counts={strip.range.governorates} picked={filters.gov} onPick={(gov) => set({ gov })} />
                <div className="mt-3 border-t border-[var(--card-border)] pt-3">
                  {strip.range.governorates.slice(0, 5).map((g) => (
                    <MeterRow
                      key={g.code}
                      label={governorateName(g.code, lang)}
                      value={g.orders}
                      max={strip.range.governorates[0]?.orders ?? 1}
                      shown={formatCount(g.orders)}
                    />
                  ))}
                </div>
              </>
            ) : props.stripError ? (
              <RailFailed />
            ) : (
              <RailSkeleton rows={5} />
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}

const inMillions = (n: number) => (n / 1_000_000).toFixed(n < 10_000_000 ? 2 : 1);

/** A big amount in the band's room: "6.41M" (whole dinars on hover). In Arabic the word sits small after the number, so it is never cut. */
function ShortAmount({ value }: { value: number }) {
  const lang = useConsoleLang();
  if (value < 1_000_000) return <CountUp value={value} format={formatCount} />;
  if (lang === "en") return <CountUp value={value} format={(n) => `${inMillions(n)}M`} />;
  return (
    <>
      <CountUp value={value} format={inMillions} /> <span className="text-[13px] font-medium text-white/70">مليون</span>
    </>
  );
}

/** The dark band: today in one sentence, then four numbers. */
function TodayBand({ strip, error, onRetry }: { strip: OrdersStrip | undefined; error: unknown; onRetry: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  if (!strip) {
    if (error) return <LoadError what={t("the numbers", "الأرقام")} error={error} onRetry={onRetry} compact />;
    return <div className="h-[137px] animate-pulse rounded-[28px] bg-[#1E1E1E]/90" aria-busy="true" />;
  }
  const today = strip.today;
  const change = changeWords(today.orders, today.last_week_same_time, lang);
  const share = strip.delivered_30d.ended >= 20 ? strip.delivered_30d.delivered / strip.delivered_30d.ended : null;
  const busiest = today.hours.reduce((best, n, h) => (n > (today.hours[best] ?? 0) ? h : best), 0);

  return (
    <HeroStrip label={t("Today across every shop", "اليوم بكل المتاجر")}>
      <HeroCell label={t("Orders today, every shop", "طلبات اليوم، كل المتاجر")} wide note={change.text} noteTone={change.tone}>
        <p className="mt-1 text-[40px] font-semibold leading-none tabular-nums">
          <CountUp value={today.orders} format={formatCount} />
        </p>
      </HeroCell>
      <HeroCell
        label={t("Order value today, IQD", "قيمة طلبات اليوم، دينار")}
        value={<ShortAmount value={today.value} />}
        valueTitle={formatIQD(today.value)}
        note={t("before delivery and returns", "قبل التوصيل والراجع")}
      />
      <HeroCell
        label={t("Delivered, last 30 days", "توصّل، آخر 30 يوم")}
        value={share === null ? "—" : `${Math.round(share * 100)}%`}
        note={
          share === null
            ? t("shown from 20 finished parcels", "يطلع من 20 طرد خلص")
            : t(
                `${formatCount(strip.delivered_30d.delivered)} of ${formatCount(strip.delivered_30d.ended)} finished parcels`,
                `${formatCount(strip.delivered_30d.delivered)} من ${formatCount(strip.delivered_30d.ended)} طرد خلص`,
              )
        }
        noteTone={share !== null && share < 0.7 ? "bad" : "plain"}
      />
      <HeroCell
        label={t("Shops with an order today", "متاجر وصلها طلب اليوم")}
        value={
          <span>
            <CountUp value={today.shops} format={formatCount} />
            <span className="text-lg text-white/50"> / {formatCount(strip.shops_total)}</span>
          </span>
        }
        note={t("of the shops that sell", "من المتاجر اللي تبيع")}
      />
      <HeroCell label={t("By hour, Baghdad time", "حسب الساعة، توقيت بغداد")} note={today.orders > 0 ? t(`busiest at ${busiest}:00`, `أكثر ساعة ${busiest}:00`) : t("no orders yet today", "بعد ماكو طلبات اليوم")}>
        <div className="mt-2 w-full max-w-[200px]">
          <HourBars
            values={today.hours}
            currentHour={today.hour_now}
            onDark
            height={44}
            summary={t(`Orders by hour today, ${today.orders} so far`, `الطلبات حسب الساعة اليوم، ${today.orders} لحد الآن`)}
          />
        </div>
      </HeroCell>
    </HeroStrip>
  );
}

function Stream(props: AllOrdersViewProps) {
  const t = useT();
  const { orders, fresh, gap } = props;

  if (orders === null) {
    if (props.ordersError) {
      return <LoadError what={t("the orders", "الطلبات")} error={props.ordersError} onRetry={props.onRetryOrders} shows="list" compact />;
    }
    return (
      <ul className="space-y-3" aria-busy="true">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-[116px] animate-pulse rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)]" />
        ))}
      </ul>
    );
  }

  const filtered = Boolean(props.filters.q || props.filters.shop || props.filters.gov || props.filters.group);

  return (
    <section aria-label={t("Orders", "الطلبات")} className="min-w-0 space-y-3">
      {fresh > 0 && (
        <button
          type="button"
          onClick={props.onShowFresh}
          className="sticky top-3 z-10 mx-auto flex items-center gap-2 rounded-full bg-[#1E1E1E] px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-black/20 hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E]"
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
          {gap
            ? t(`${fresh}+ new since you looked`, `${fresh}+ طلب جديد من آخر مرة شفت`)
            : fresh === 1
              ? t("1 new since you looked", "طلب جديد من آخر مرة شفت")
              : t(`${fresh} new since you looked`, fresh === 2 ? "طلبين جداد من آخر مرة شفت" : `${fresh} ${fresh <= 10 ? "طلبات جديدة" : "طلب جديد"} من آخر مرة شفت`)}
        </button>
      )}

      {orders.length === 0 ? (
        <div className="rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)]">
          <EmptyState icon={Inbox} title={filtered ? t("No order fits these filters", "ماكو طلب يطابق هالفلاتر") : t("No orders in this time yet", "بعد ماكو طلبات بهالوقت")}>
            {filtered
              ? t("Clear a filter or pick a longer time to see more.", "شيل فلتر أو اختار وقت أطول حتى تشوف أكثر.")
              : t("Orders from every shop appear here the moment they come in.", "طلبات كل المتاجر تطلع هنا أول ما توصل.")}
          </EmptyState>
        </div>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => (
            <OrderStreamCard
              key={order.id}
              order={order}
              now={props.now}
              arrived={props.arrived.has(order.id)}
              revealed={props.revealed[order.id]}
              revealing={props.revealing === order.id}
              onReveal={() => props.onReveal(order.id)}
              onOpenPerson={props.onOpenPerson}
            />
          ))}
        </ul>
      )}

      {props.hasMore && orders.length > 0 && (
        <div className="flex flex-col items-center gap-2 pt-2">
          <button
            type="button"
            onClick={props.onLoadOlder}
            disabled={props.olderLoading}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-foreground hover:bg-foreground/[0.03] disabled:opacity-60"
          >
            {props.olderLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
            {t("Show older orders", "اظهر طلبات أقدم")}
          </button>
          {props.olderFailed && (
            <p role="alert" className="text-[13px] text-[var(--ink-red)]">
              {t("Could not load older orders. Press again.", "ما كدرنا نجيب الأقدم. دوس مرة ثانية.")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** A side card whose numbers did not load; the band above has "Try again" for all of them. */
function RailFailed() {
  const t = useT();
  return <p className="py-3 text-[13px] text-foreground/70">{t("These numbers did not load.", "هاي الأرقام ما انحمّلت.")}</p>;
}

function RailSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cn("h-4 animate-pulse rounded bg-foreground/[0.06]", i % 2 ? "w-4/5" : "w-full")} />
      ))}
    </div>
  );
}
