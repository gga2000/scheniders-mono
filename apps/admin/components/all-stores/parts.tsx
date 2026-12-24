"use client";

import { ChevronDown, Search, X } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import { TONE, type Tone } from "@/components/shared/kit";
import { useT, type ConsoleLang } from "@/lib/console-lang";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";

/*
 * Parts the All orders and All customers pages share (build plan package 5):
 * a shop's badge, a person's initial, the filter controls.
 */

/** Shops get one of these soft colours by their id, the same on every card and bar. */
const SHOP_TONES: readonly Tone[] = ["violet", "blue", "green", "amber", "red"];

export function shopTone(id: string): Tone {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return SHOP_TONES[hash % SHOP_TONES.length] ?? "grey";
}

/** The parts of a split bar, by place (biggest shop first): one ink, so no shop reads as "refused" red. */
const SHARE_SHADES = ["bg-foreground/90", "bg-foreground/60", "bg-foreground/35", "bg-foreground/20"] as const;

export function shareShade(index: number): string {
  return SHARE_SHADES[Math.min(index, SHARE_SHADES.length - 1)] ?? SHARE_SHADES[0];
}

/**
 * What was bought, as one line. The first item sets the line's direction (put
 * it in a `name-dir` box) and every other one keeps its own, so an Arabic name
 * and "2×" beside an English one stay in order.
 */
export function ItemNames({ items }: { items: readonly { name: string | null; qty: number }[] }) {
  const t = useT();
  return items.map((item, i) => {
    const words = `${item.qty > 1 ? `${formatCount(item.qty)}× ` : ""}${item.name ?? t("Item", "منتج")}`;
    return (
      <Fragment key={i}>
        {i > 0 && "، "}
        {i === 0 ? words : <bdi>{words}</bdi>}
      </Fragment>
    );
  });
}

/** The first letter a name shows in its tile; "?" for none. */
export function initialOf(name: string | null): string {
  const first = name?.trim().match(/\p{L}|\p{N}/u)?.[0];
  return first ? first.toUpperCase() : "?";
}

/** A shop as a small logo (or its initial on its colour) with its name and number. */
export function ShopBadge({
  shop,
  size = "sm",
  showCode = true,
  showName = true,
  className,
}: {
  shop: { id: string; name: string | null; code: string | null; logo: string | null };
  size?: "xs" | "sm";
  showCode?: boolean;
  /** Off: the tile alone, with the name on hover. */
  showName?: boolean;
  className?: string;
}) {
  const tile = size === "xs" ? "h-5 w-5 rounded-md text-[13px] leading-none" : "h-6 w-6 rounded-lg text-xs";
  const name = shop.name ?? "—";
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)} title={shop.code ? `${name} #${shop.code}` : name}>
      {shop.logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- shop logos live on any host the shop chose; next/image needs each host listed.
        <img src={shop.logo} alt="" className={cn("shrink-0 object-cover", tile)} />
      ) : (
        <span className={cn("flex shrink-0 items-center justify-center font-bold", tile, TONE[shopTone(shop.id)].soft)} aria-hidden="true">
          {initialOf(shop.name)}
        </span>
      )}
      {showName && <span className="name-dir min-w-0 truncate text-[13px] font-semibold text-foreground" title={name}>{name}</span>}
      {showCode && shop.code && <span className="shrink-0 text-xs tabular-nums text-foreground/60">#{shop.code}</span>}
    </span>
  );
}

/** A person's initial on a soft square: the mark at the start of a card or row. */
export function PersonTile({ name, tone = "grey", size = "md" }: { name: string | null; tone?: Tone; size?: "md" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center font-bold",
        size === "lg" ? "h-14 w-14 rounded-2xl text-2xl" : "h-10 w-10 rounded-xl text-base",
        TONE[tone].soft,
      )}
    >
      {initialOf(name)}
    </span>
  );
}

/** The page's search box: what it searches is in its placeholder. */
export function SearchBox({
  value,
  onChange,
  placeholder,
  label,
  clearLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  clearLabel: string;
}) {
  return (
    <label className="relative flex min-w-[240px] flex-1 items-center">
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-foreground/50" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] pl-9 pr-9 text-sm text-foreground placeholder:text-foreground/50 focus:outline-none focus:ring-2 focus:ring-foreground/20"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-2 rounded-lg p-1 text-foreground/60 hover:bg-foreground/5 hover:text-foreground"
          aria-label={clearLabel}
          title={clearLabel}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </label>
  );
}

/** A filter as a native list, styled as the page's controls: every choice reachable by keyboard and screen reader. */
export function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="relative flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        title={label}
        className={cn(
          "h-10 max-w-[220px] cursor-pointer appearance-none truncate rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] pl-3 pr-9 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-foreground/20",
          value ? "text-foreground" : "text-foreground/70",
        )}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-foreground/70" aria-hidden="true" />
    </label>
  );
}

/** Every governorate, in the language of the page, for a filter. */
export function governorateOptions(lang: ConsoleLang) {
  return IRAQ_GOVERNORATES.map((g) => ({ code: g.oms_code, name: lang === "ar" ? g.name : g.name_en })).sort((a, b) =>
    a.name.localeCompare(b.name, lang),
  );
}

/** A status chip that filters: its count, its colour when picked. */
export function FilterChip({
  label,
  count,
  tone,
  picked,
  onClick,
}: {
  label: string;
  count: number | null;
  tone: Tone;
  picked: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[13px] font-semibold transition-colors",
        picked
          ? "border-foreground bg-foreground text-background"
          : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground/80 hover:text-foreground",
      )}
    >
      {tone !== "grey" && <span className={cn("h-2 w-2 rounded-full", TONE[tone].solid)} aria-hidden="true" />}
      {label}
      {count !== null && <span className={cn("tabular-nums", picked ? "text-background/70" : "text-foreground/60")}>{formatCount(count)}</span>}
    </button>
  );
}
