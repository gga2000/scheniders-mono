"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Phone, Users } from "lucide-react";
import type { ReactNode } from "react";
import { CountUp, EmptyState, HeroCell, HeroStrip, PageHead, TONE, ToneChip } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { useConsoleLang, useT } from "@/lib/console-lang";
import {
  CUSTOMERS_PAGE,
  SEGMENTS,
  SEGMENT_WORDS,
  deliveredShare,
  governorateName,
  shortWhen,
  type CustomerRow,
  type CustomerSort,
  type CustomersPage,
  type CustomersSummary,
  type StoreShopOption,
} from "@/lib/all-stores";
import type { CustomerFilters } from "@/hooks/use-all-stores";
import { countAr, formatCount, formatDay, formatIQD, type ArabicCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FilterChip, FilterSelect, PersonTile, SearchBox, ShopBadge, governorateOptions, shareShade } from "./parts";

export interface AllCustomersViewProps {
  filters: CustomerFilters;
  onFilters: (next: CustomerFilters) => void;
  offset: number;
  onOffset: (offset: number) => void;
  summary: CustomersSummary | undefined;
  summaryError: unknown;
  onRetrySummary: () => void;
  shops: readonly StoreShopOption[];
  page: CustomersPage | undefined;
  pageError: unknown;
  onRetryPage: () => void;
  /** A newer page is on its way: the list stays, a little faded. */
  pageLoading: boolean;
  onOpen: (key: string) => void;
  now: Date;
  langSwitch?: ReactNode;
}

const NUMBERS_AR: ArabicCount = { one: "رقم", two: "رقمين", few: "أرقام" };

/** The list's columns: one grid for the head and every row, so they line up. */
const COLUMNS = "grid grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_64px_120px_120px_120px] items-center gap-4";

/**
 * «كل الزبائن» (build plan package 5, ideas 32-34, screen 6): every shop's
 * customers as people. One person is one phone, joined with the second
 * number on their orders and any "Same person" join. The band says how many
 * people buy, how many buy from more than one shop and how many come back;
 * the list shows where each person buys and what they spent, sorted in the
 * database. A row opens the person's window.
 */
export function AllCustomersView(props: AllCustomersViewProps) {
  const { filters, onFilters, summary } = props;
  const t = useT();
  const lang = useConsoleLang();
  const set = (patch: Partial<CustomerFilters>) => {
    onFilters({ ...filters, ...patch });
    props.onOffset(0);
  };
  const segmentCount = (segment: (typeof SEGMENTS)[number]): number | null => {
    if (!summary) return null;
    if (segment === "many_shops") return summary.many_shops;
    if (segment === "repeat") return summary.repeat;
    if (segment === "refuse") return summary.refuse_often;
    if (segment === "new") return summary.new_week;
    return null;
  };

  return (
    <div className="space-y-5">
      <PageHead
        title={t("All customers", "كل الزبائن")}
        note={t("Every shop's customers as people: one person, one phone.", "زبائن كل المتاجر كأشخاص: كل شخص رقم واحد.")}
      >
        {props.langSwitch}
      </PageHead>

      <PeopleBand summary={summary} error={props.summaryError} onRetry={props.onRetrySummary} />

      <div className="flex flex-wrap items-center gap-2">
        <SearchBox
          value={filters.q}
          onChange={(q) => set({ q })}
          label={t("Search customers", "دوّر بالزبائن")}
          placeholder={t("Name or phone (4+ digits)", "الاسم أو رقم التلفون (4 أرقام أو أكثر)")}
          clearLabel={t("Clear the search", "امسح البحث")}
        />
        <FilterSelect label={t("Shop", "المتجر")} value={filters.shop ?? ""} onChange={(v) => set({ shop: v || null })}>
          <option value="">{t("Every shop", "كل المتاجر")}</option>
          {props.shops.map((s) => (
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

      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Who", "منو")}>
        <FilterChip label={t("Everyone", "الكل")} count={summary ? summary.people : null} tone="grey" picked={filters.segment === null} onClick={() => set({ segment: null })} />
        {SEGMENTS.map((segment) => (
          <FilterChip
            key={segment}
            label={lang === "ar" ? SEGMENT_WORDS[segment].ar : SEGMENT_WORDS[segment].en}
            count={segmentCount(segment)}
            tone={SEGMENT_WORDS[segment].tone}
            picked={filters.segment === segment}
            onClick={() => set({ segment: filters.segment === segment ? null : segment })}
          />
        ))}
      </div>

      <People {...props} set={set} />
    </div>
  );
}

/** The dark band: how many people buy, then four numbers about them. */
function PeopleBand({ summary, error, onRetry }: { summary: CustomersSummary | undefined; error: unknown; onRetry: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  if (!summary) {
    if (error) return <LoadError what={t("the numbers", "الأرقام")} error={error} onRetry={onRetry} compact />;
    return <div className="h-[137px] animate-pulse rounded-[28px] bg-[#1E1E1E]/90" aria-busy="true" />;
  }
  const repeatShare = summary.buyers > 0 ? summary.repeat / summary.buyers : null;
  const topGov = summary.governorates.slice(0, 3);
  const govTotal = summary.governorates.reduce((sum, g) => sum + g.people, 0);

  return (
    <HeroStrip label={t("Customers across every shop", "الزبائن بكل المتاجر")}>
      <HeroCell
        label={t("People who ordered, every shop", "ناس طلبوا، كل المتاجر")}
        wide
        note={t(
          `${formatCount(summary.buyers)} got at least one parcel · ${formatCount(summary.new_week)} new this week`,
          `${formatCount(summary.buyers)} استلموا طرد على الأقل · ${formatCount(summary.new_week)} جدد هذا الأسبوع`,
        )}
      >
        <p className="mt-1 text-[40px] font-semibold leading-none tabular-nums">
          <CountUp value={summary.people} format={formatCount} />
        </p>
      </HeroCell>
      <HeroCell
        label={t("Bought from 2+ shops", "اشتروا من أكثر من متجر")}
        value={<CountUp value={summary.many_shops} format={formatCount} />}
        note={t("the same person in two shops", "نفس الشخص بمتجرين")}
      />
      <HeroCell
        label={t("Came back for more", "رجعوا اشتروا")}
        value={repeatShare === null ? "—" : `${Math.round(repeatShare * 100)}%`}
        note={t(`${formatCount(summary.repeat)} of ${formatCount(summary.buyers)} buyers`, `${formatCount(summary.repeat)} من ${formatCount(summary.buyers)} مشتري`)}
        noteTone={repeatShare !== null && repeatShare >= 0.2 ? "good" : "plain"}
      />
      <HeroCell
        label={t("Usual order, IQD", "الطلب المعتاد، دينار")}
        value={summary.usual_order === null ? "—" : formatCount(summary.usual_order)}
        note={t("half spend more, half less", "نص يصرفون أكثر ونص أقل")}
      />
      <HeroCell label={t("Where they live", "وين ساكنين")}>
        <div className="mt-2 space-y-1.5">
          {topGov.map((g) => (
            <div key={g.code} className="grid grid-cols-[72px_1fr] items-center gap-2 text-xs min-[1360px]:grid-cols-[72px_1fr_auto]">
              <span className="truncate text-white/80" title={governorateName(g.code, lang)}>{governorateName(g.code, lang)}</span>
              <span className="hidden h-1.5 rounded-full bg-white/10 min-[1360px]:block">
                <span className="block h-1.5 rounded-full bg-white/70" style={{ width: `${govTotal > 0 ? Math.max(4, (g.people / (topGov[0]?.people ?? 1)) * 100) : 0}%` }} />
              </span>
              <span className="text-right tabular-nums text-white/70">{formatCount(g.people)}</span>
            </div>
          ))}
        </div>
      </HeroCell>
    </HeroStrip>
  );
}

function SortHead({
  label,
  sort,
  filters,
  set,
  align = "left",
}: {
  label: string;
  sort: CustomerSort | null;
  filters: CustomerFilters;
  set: (patch: Partial<CustomerFilters>) => void;
  align?: "left" | "right";
}) {
  const t = useT();
  if (!sort) return <span className={cn(align === "right" && "text-right")}>{label}</span>;
  const active = filters.sort === sort;
  const Arrow = filters.dir === "desc" ? ArrowDown : ArrowUp;
  return (
    <button
      type="button"
      onClick={() => set({ sort, dir: active && filters.dir === "desc" ? "asc" : "desc" })}
      aria-pressed={active}
      title={active ? (filters.dir === "desc" ? t(`${label}: high to low`, `${label}: من الأكثر للأقل`) : t(`${label}: low to high`, `${label}: من الأقل للأكثر`)) : label}
      className={cn("inline-flex items-center gap-1 hover:text-foreground", align === "right" && "justify-self-end", active && "text-foreground")}
    >
      {label}
      {active && <Arrow className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
}

function People(props: AllCustomersViewProps & { set: (patch: Partial<CustomerFilters>) => void }) {
  const t = useT();
  const { page, filters, set } = props;

  if (!page) {
    if (props.pageError) {
      return <LoadError what={t("the customers", "الزبائن")} error={props.pageError} onRetry={props.onRetryPage} shows="list" compact />;
    }
    return (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-[68px] animate-pulse rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]" />
        ))}
      </div>
    );
  }

  const filtered = Boolean(filters.q || filters.shop || filters.gov || filters.segment);
  const from = page.total === 0 ? 0 : props.offset + 1;
  const to = Math.min(props.offset + CUSTOMERS_PAGE, page.total);

  return (
    <section aria-label={t("Customers", "الزبائن")} className={cn("@container space-y-2 transition-opacity", props.pageLoading && "opacity-60")}>
      <div className={cn(COLUMNS, "px-5 text-xs font-semibold text-foreground/60")}>
        <SortHead label={t("Person", "الشخص")} sort={null} filters={filters} set={set} />
        <SortHead label={t("Shops they buy from", "يشترون من")} sort="shops" filters={filters} set={set} />
        <SortHead label={t("Orders", "طلبات")} sort="orders" filters={filters} set={set} align="right" />
        <SortHead label={t("Delivered", "توصّل")} sort="delivered_share" filters={filters} set={set} />
        <SortHead label={t("Spent", "صرف")} sort="spent" filters={filters} set={set} align="right" />
        <SortHead label={t("Last order", "آخر طلب")} sort="last" filters={filters} set={set} align="right" />
      </div>

      {page.rows.length === 0 ? (
        <div className="rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)]">
          <EmptyState icon={Users} title={filtered ? t("Nobody fits these filters", "ماكو أحد يطابق هالفلاتر") : t("No customers yet", "بعد ماكو زبائن")}>
            {filtered
              ? t("Clear a filter or the search to see more people.", "شيل فلتر أو البحث حتى تشوف ناس أكثر.")
              : t("A person shows here with their first order at any shop.", "أي شخص يطلع هنا من أول طلب إله بأي متجر.")}
          </EmptyState>
        </div>
      ) : (
        <ul className="space-y-2">
          {page.rows.map((row) => (
            <PersonRow key={row.key} row={row} now={props.now} onOpen={() => props.onOpen(row.key)} />
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between px-1 pt-2 text-[13px] text-foreground/70">
        <span className="tabular-nums">
          {t(`${formatCount(from)}-${formatCount(to)} of ${formatCount(page.total)} people`, `${formatCount(from)}-${formatCount(to)} من ${formatCount(page.total)} شخص`)}
        </span>
        <div className="flex items-center gap-2">
          <PageButton
            disabled={props.offset === 0}
            onClick={() => props.onOffset(Math.max(0, props.offset - CUSTOMERS_PAGE))}
            label={t("Previous", "السابق")}
            icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
          />
          <PageButton
            disabled={to >= page.total}
            onClick={() => props.onOffset(props.offset + CUSTOMERS_PAGE)}
            label={t("Next", "التالي")}
            icon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
            iconAfter
          />
        </div>
      </div>
    </section>
  );
}

function PageButton({
  disabled,
  onClick,
  label,
  icon,
  iconAfter = false,
}: {
  disabled: boolean;
  onClick: () => void;
  label: string;
  icon: ReactNode;
  iconAfter?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-1.5 font-semibold text-foreground hover:bg-foreground/[0.03] disabled:opacity-40"
    >
      {!iconAfter && icon}
      {label}
      {iconAfter && icon}
    </button>
  );
}

/** One person: who, where they buy, how their parcels end, what they spent. */
function PersonRow({ row, now, onOpen }: { row: CustomerRow; now: Date; onOpen: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const share = deliveredShare(row.delivered, row.refused);
  const ended = row.delivered + row.refused;
  const place = [row.city, row.gov ? governorateName(row.gov, lang) : null].filter(Boolean);
  const placeLine = place.length === 2 && place[0] === place[1] ? place[0] : place.join(" · ");
  const shown = row.shop_list.slice(0, 2);

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          COLUMNS,
          "w-full rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-3 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-foreground/20",
        )}
      >
        <span className="flex min-w-0 items-center gap-3">
          <PersonTile name={row.name} tone={row.top ? "green" : "grey"} />
          <span className="min-w-0">
            <span className="flex min-w-0 items-center gap-2">
              <span className="name-dir truncate text-[15px] font-semibold text-foreground" title={row.name ?? undefined}>{row.name ?? t("No name", "بدون اسم")}</span>
              {row.top && <ToneChip tone="green">{t("Top spender", "من الأكثر صرف")}</ToneChip>}
            </span>
            <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-foreground/70">
              <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="shrink-0 whitespace-nowrap tabular-nums" lang="en">
                {row.phone ?? "—"}
              </span>
              {row.phones > 1 && <span className="name-dir shrink-0 whitespace-nowrap text-xs text-foreground/60">{t(`+${row.phones - 1} number${row.phones === 2 ? "" : "s"}`, `و${countAr(row.phones - 1, NUMBERS_AR)} غيره`)}</span>}
              {placeLine && <span className="name-dir truncate text-foreground/60" title={placeLine}>{placeLine}</span>}
            </span>
          </span>
        </span>

        <span className="min-w-0">
          {/* What they spent at each shop, as one bar, the biggest shop darkest. One shop needs no bar. */}
          {row.spent > 0 && row.shop_list.length > 1 && (
            <span className="mb-1.5 flex h-1.5 overflow-hidden rounded-full bg-foreground/[0.06]" aria-hidden="true">
              {row.shop_list.map((s, i) => (
                <span key={s.id} className={shareShade(i)} style={{ width: `${(s.spent / row.spent) * 100}%` }} />
              ))}
            </span>
          )}
          <span className="flex min-w-0 items-center gap-2">
            {/* Two shops where there is room for their names, one on a narrow screen. */}
            {shown.map((s, i) => (
              <ShopBadge
                key={s.id}
                shop={s}
                size="xs"
                showCode={false}
                className={cn("min-w-0", i > 0 && "hidden @min-[1100px]:inline-flex", shown.length > 1 && "@min-[1100px]:max-w-[50%]")}
              />
            ))}
            {row.shops > 1 && <span className="shrink-0 text-xs text-foreground/60 @min-[1100px]:hidden">+{row.shops - 1}</span>}
            {row.shops > shown.length && (
              <span className="hidden shrink-0 text-xs text-foreground/60 @min-[1100px]:inline">+{row.shops - shown.length}</span>
            )}
          </span>
        </span>

        <span className="text-right text-[15px] font-semibold tabular-nums text-foreground">{formatCount(row.orders)}</span>

        <span className="min-w-0">
          {ended > 0 && share !== null ? (
            <>
              <span className="flex h-1.5 overflow-hidden rounded-full bg-foreground/[0.06]" aria-hidden="true">
                <span className={TONE.green.solid} style={{ width: `${share * 100}%` }} />
                <span className={TONE.red.solid} style={{ width: `${(1 - share) * 100}%` }} />
              </span>
              <span className="name-dir mt-1 block whitespace-nowrap text-xs tabular-nums text-foreground/70">
                {t(`${row.delivered} of ${ended}`, `${row.delivered} من ${ended}`)}
                {row.refused > 0 && (
                  <>
                    {" · "}
                    <bdi className="text-[var(--ink-red)]">{t(`${row.refused} refused`, `${row.refused} رفض`)}</bdi>
                  </>
                )}
              </span>
            </>
          ) : (
            <span className="name-dir block text-xs text-foreground/60">{row.open > 0 ? t(`${row.open} on the way`, `${row.open} بالطريق`) : "—"}</span>
          )}
        </span>

        <span className="text-right text-[15px] font-semibold tabular-nums text-foreground">{formatIQD(row.spent)}</span>

        <span className="whitespace-nowrap text-right text-xs text-foreground/60" title={row.last_at ? formatDay(row.last_at, now, lang) : undefined}>
          {row.last_at ? shortWhen(row.last_at, now, lang) : "—"}
        </span>
      </button>
    </li>
  );
}
