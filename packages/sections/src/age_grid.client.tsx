"use client";

// Client half of `age_grid`: the chips, the count, the cards and the
// product sheet. The schema and the registry entry live in
// `./age_grid.tsx`, so the definition stays server-safe.

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { ageWord, fitsAge, pixelContentsFromItems, type LocaleCode, type SizeChart } from "@scheniders/shared";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { isOptimizableImageHost } from "./helpers/image";
import { useKidsAge, useKidsAgeHydrated } from "./helpers/kids-age-store";
import type { KidsItem } from "./helpers/kids-items";
import { AgeBadgeText, KidsPanel, KidsPrice } from "./helpers/kids-panel.client";
import { kidsString } from "./helpers/kids-strings";
import { trackPixel } from "./helpers/pixels";
import { readsRtl } from "./helpers/reading";
import { StoreLink } from "./helpers/store-context";
import { useEarlyTap } from "./helpers/use-early-tap";
import { cn, PRESSABLE } from "./helpers/utils";

export interface KidsCategory {
  id: string;
  name: string;
}

/** Card tints, in turn: the store's own soft colours. */
const TINTS = [
  "var(--bk-surface-alt, #e2f0fa)",
  "var(--bk-primary-soft, #ffe9dc)",
  "var(--bk-decor-b, #e2f4ea)",
  "var(--bk-accent, #fff0b8)",
];

/** Cards pop in when the age or the chip changes; reduced motion skips it. */
const CSS = `
@keyframes bk-kids-in{from{opacity:0;transform:scale(.8) translateY(16px)}}
@keyframes bk-kids-rise{from{transform:translateY(105%)}}
@media (prefers-reduced-motion:no-preference){
[data-kids-enter]{animation:bk-kids-in .55s cubic-bezier(.34,1.56,.64,1) both;animation-delay:var(--bk-kids-delay,0ms)}
[data-kids-sheet][open]{animation:bk-kids-rise .55s cubic-bezier(.22,.9,.24,1) both}
}
`;

const PLUS = "M12 5v14M5 12h14";
const CHECK = "M5 12.5l4.5 4.5L19 7";
const CLOSE = "M6 6l12 12M18 6L6 18";

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn("flex-none", className)} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/** «7 حاجات تناسب عمر سنتين», or the store's count before an age is chosen. */
export function countLine(n: number, age: number | null, locale: LocaleCode): string {
  if (age === null) return kidsString("count_all", locale, { n });
  return n === 1
    ? kidsString("fit_one", locale, { age: ageWord(age, locale) })
    : kidsString("fit_count", locale, { n, age: ageWord(age, locale) });
}

/** The items that show for this age and chip, in the grid's order. */
export function visibleItems(items: KidsItem[], age: number | null, category: string | null): KidsItem[] {
  return items.filter((i) => fitsAge(i.range, age) && (category === null || i.categoryIds.includes(category)));
}

function QuickAdd({ item, locale, onOpen }: { item: KidsItem; locale: LocaleCode; onOpen: () => void }) {
  const hydrated = useCartHydrated();
  const inCart = useCart((s) => s.items.some((i) => i.product_id === item.id));
  const addItem = useCart((s) => s.addItem);
  const done = hydrated && inCart;
  const pickFirst = item.options.length > 0;

  function add() {
    if (pickFirst) {
      onOpen();
      return;
    }
    if (item.maxQty <= 0) return;
    addItem({
      product_id: item.id,
      variant_id: null,
      name: item.name,
      variant_name: null,
      price: item.price,
      quantity: 1,
      image_url: item.image,
      base_price: item.price,
      ...(item.priceTiers ? { price_tiers: item.priceTiers } : {}),
    });
    trackPixel("AddToCart", pixelContentsFromItems([{ product_id: item.id, price: item.price, quantity: 1 }]));
  }
  const earlyTap = useEarlyTap(add);

  return (
    <button
      type="button"
      data-kids-quick={item.id}
      disabled={item.soldOut}
      aria-label={pickFirst ? kidsString("open_name", locale, { name: item.name }) : kidsString("add_name", locale, { name: item.name })}
      {...earlyTap}
      onClick={(e) => {
        e.stopPropagation();
        add();
      }}
      className={cn("grid size-[38px] flex-none place-items-center rounded-full disabled:opacity-40", PRESSABLE)}
      style={{
        backgroundColor: done && !pickFirst ? "var(--bk-success, #2f7a57)" : "var(--bk-ink, #23201f)",
        color: "var(--bk-surface, #fffbf5)",
      }}
    >
      <Icon d={done && !pickFirst ? CHECK : PLUS} className="size-[18px]" />
    </button>
  );
}

function Card({
  item,
  index,
  entering,
  locale,
  onOpen,
}: {
  item: KidsItem;
  index: number;
  entering: boolean;
  locale: LocaleCode;
  onOpen: () => void;
}) {
  const rtl = readsRtl(locale);
  return (
    <article
      data-kids-card={item.id}
      data-sold-out={item.soldOut ? "true" : undefined}
      data-kids-enter={entering ? "" : undefined}
      className={cn("relative flex flex-col p-2.5 pb-3", item.soldOut && "opacity-60")}
      style={{
        backgroundColor: TINTS[index % TINTS.length],
        borderRadius: "var(--bk-radius-card, 28px)",
        ["--bk-kids-delay" as string]: `${Math.min(index, 8) * 60}ms`,
      }}
    >
      {item.range && (
        <span
          data-kids-age-badge
          className={cn("absolute top-2.5 z-[1] h-6 rounded-xl px-2 font-bk-body text-[11.5px] font-semibold leading-6 text-bk-ink", rtl ? "right-2.5" : "left-2.5")}
          style={{ backgroundColor: "color-mix(in srgb, var(--bk-surface, #fffbf5) 85%, transparent)" }}
        >
          <AgeBadgeText item={item} locale={locale} />
        </span>
      )}
      <button type="button" onClick={onOpen} aria-label={kidsString("open_name", locale, { name: item.name })} className="relative block h-32 sm:h-44">
        {item.image && (
          <Image
            src={item.image}
            alt=""
            fill
            sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 280px"
            unoptimized={!isOptimizableImageHost(item.image)}
            className="object-contain p-1.5 drop-shadow-[0_12px_10px_rgba(35,32,31,0.18)]"
          />
        )}
      </button>
      <StoreLink href={item.href} data-i18n-field className="mt-1 block font-bk-display text-base font-bold leading-snug text-bk-ink">
        {item.name}
      </StoreLink>
      <span className={cn("mt-1.5 flex items-center justify-between gap-2", rtl && "[direction:rtl]")}>
        {item.soldOut ? (
          <span className="font-bk-body text-sm font-semibold text-bk-ink-soft">{kidsString("sold_out", locale)}</span>
        ) : (
          <KidsPrice amount={item.price} locale={locale} className="font-bk-body text-[14.5px] text-bk-ink" />
        )}
        <QuickAdd item={item} locale={locale} onOpen={onOpen} />
      </span>
    </article>
  );
}

function Sheet({
  item,
  onClose,
  age,
  charts,
  wrapPrice,
  locale,
}: {
  item: KidsItem | null;
  onClose: () => void;
  age: number | null;
  charts: SizeChart[];
  wrapPrice: number | null;
  locale: LocaleCode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const rtl = readsRtl(locale);
  const open = item !== null;
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      const prev = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      return () => {
        document.documentElement.style.overflow = prev;
      };
    }
    if (dialog.open) dialog.close();
    return undefined;
  }, [open]);
  // Another product starts at the top of its own sheet.
  const itemId = item?.id ?? null;
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [itemId]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-kids-sheet
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain bg-bk-surface p-0 text-bk-ink backdrop:bg-[rgba(35,32,31,0.45)] [scrollbar-width:none] sm:mx-auto sm:max-w-md"
      style={{ borderRadius: "34px 34px 0 0" }}
    >
      {item && (
        <div className="px-[18px] pb-[22px]">
          {/* The grip, the name and the close button stay in view while the
              sizes and the add button scroll under them. */}
          <div data-kids-sheet-head className="sticky top-0 z-10 -mx-[18px] bg-bk-surface px-[18px] pb-2.5 pt-2.5">
            <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded bg-bk-divider" />
            <div className={cn("flex items-center justify-between gap-3", rtl && "[direction:rtl]")}>
              <h2 id={titleId} data-i18n-field className="font-bk-display text-2xl font-extrabold leading-snug">
                {item.name}
              </h2>
              <button type="button" onClick={onClose} aria-label={kidsString("close", locale)} className="grid size-9 flex-none place-items-center rounded-full bg-bk-surface-alt">
                <Icon d={CLOSE} className="size-[15px]" />
              </button>
            </div>
          </div>
          <div className="relative mb-3 grid h-[220px] place-items-center" style={{ backgroundColor: TINTS[1], borderRadius: 30 }}>
            {item.image && (
              <Image
                src={item.image}
                alt={item.name}
                fill
                sizes="(max-width: 640px) 90vw, 400px"
                unoptimized={!isOptimizableImageHost(item.image)}
                className="object-contain p-4 drop-shadow-[0_18px_14px_rgba(35,32,31,0.2)]"
              />
            )}
          </div>
          <KidsPanel item={item} age={age} charts={charts} wrapPrice={wrapPrice} locale={locale} onAdded={onClose} />
          <StoreLink href={item.href} className="mt-3 block text-center font-bk-body text-[13px] font-semibold text-bk-ink-soft underline underline-offset-4">
            {kidsString("full_page", locale)}
          </StoreLink>
        </div>
      )}
    </dialog>
  );
}

export function AgeGridClient({
  heading,
  items,
  categories,
  charts,
  wrapPrice,
  locale,
}: {
  heading: string;
  items: KidsItem[];
  categories: KidsCategory[];
  charts: SizeChart[];
  wrapPrice: number | null;
  locale: LocaleCode;
}) {
  useKidsAgeHydrated();
  const age = useKidsAge((s) => s.age);
  const rtl = readsRtl(locale);
  const [category, setCategory] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  // Every change after the first paint re-animates the cards.
  const [round, setRound] = useState(0);
  const seen = useRef<string | null>(null);
  const filterKey = `${age ?? ""}|${category ?? ""}`;
  useEffect(() => {
    if (seen.current !== null && seen.current !== filterKey) setRound((r) => r + 1);
    seen.current = filterKey;
  }, [filterKey]);

  const list = visibleItems(items, age, category);
  const openItem = openId ? (items.find((i) => i.id === openId) ?? null) : null;

  return (
    <section data-age-grid id="shop" className="mx-auto max-w-6xl px-[18px] pt-[22px]">
      <style href="bk-kids-grid" precedence="bk-sections">
        {CSS}
      </style>
      {heading && <h2 className="mb-3 font-bk-display text-[29px] font-extrabold leading-snug text-bk-ink">{heading}</h2>}
      {categories.length > 0 && (
        <div data-kids-chips className={cn("flex gap-1.5 overflow-x-auto [scrollbar-width:none]", rtl && "[direction:rtl]")}>
          {[{ id: null, name: kidsString("all", locale) }, ...categories].map((c) => {
            const on = category === c.id;
            return (
              <button
                key={c.id ?? "all"}
                type="button"
                aria-pressed={on}
                onClick={() => setCategory(c.id)}
                className={cn("h-10 flex-none rounded-full px-4 font-bk-body text-sm font-semibold transition-colors", on ? "bg-bk-ink text-bk-surface" : "text-bk-ink")}
                style={on ? undefined : { backgroundColor: "var(--bk-primary-soft, #ffe9dc)" }}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      )}
      <p aria-live="polite" data-kids-count className="mt-2.5 font-bk-body text-[13px] text-bk-ink-soft">
        {countLine(list.length, age, locale)}
      </p>
      <div key={round} data-kids-grid className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {list.map((item, i) => (
          <Card key={item.id} item={item} index={i} entering={round > 0} locale={locale} onOpen={() => setOpenId(item.id)} />
        ))}
        {list.length === 0 && (
          <p className="col-span-full px-2.5 py-8 text-center font-bk-body text-sm leading-loose text-bk-ink-soft">{kidsString("none_for_age", locale)}</p>
        )}
      </div>
      <Sheet item={openItem} onClose={() => setOpenId(null)} age={age} charts={charts} wrapPrice={wrapPrice} locale={locale} />
    </section>
  );
}
