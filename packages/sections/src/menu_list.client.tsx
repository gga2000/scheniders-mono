"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import { BOX_BUILDER_ANCHOR } from "./helpers/box";
import { useCart } from "./helpers/cart-store";
import { formatPriceParts } from "./helpers/format";
import { isOptimizableImageHost } from "./helpers/image";
import { menuString } from "./helpers/menu-strings";
import { MaterialIcon } from "./helpers/primitives";
import { trackPixel } from "./helpers/pixels";
import { QuantityNumber } from "./helpers/quantity-number";
import { StoreLink } from "./helpers/store-context";
import { readsRtl } from "./helpers/reading";
import { useEarlyTap } from "./helpers/use-early-tap";
import { cn, PRESSABLE } from "./helpers/utils";

export interface MenuRow {
  id: string;
  name: string;
  line: string;
  price: number;
  image: string | null;
  soldOut: boolean;
  /** Sold in options: the row opens the dish's page instead of adding. */
  byVariant: boolean;
  href: string;
}

export interface MenuGroup {
  id: string;
  name: string;
  description: string;
  rows: MenuRow[];
}

function calm(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function Price({ amount, locale }: { amount: number; locale: LocaleCode }) {
  const p = formatPriceParts(amount, locale);
  return (
    <b dir="ltr" className="whitespace-nowrap text-base font-bold tabular-nums text-bk-ink [unicode-bidi:isolate]">
      {p.amount}
      <small className="ms-1 font-bk-body text-[0.72em] font-medium">{p.currency}</small>
    </b>
  );
}

/** How far down a sticky site header reaches, so the tabs stick under it. */
function useHeaderOffset(): number {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const header = document.querySelector("header");
    if (!header) return;
    const measure = () => {
      const pos = getComputedStyle(header).position;
      setOffset(pos === "sticky" || pos === "fixed" ? header.offsetHeight : 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  return offset;
}

function QuickAdd({ row, locale }: { row: MenuRow; locale: LocaleCode }) {
  const qty = useCart((s) => s.items.find((i) => i.product_id === row.id && i.variant_id === null && !i.line_key)?.quantity ?? 0);
  const addItem = useCart((s) => s.addItem);
  const updateQuantity = useCart((s) => s.updateQuantity);

  const add = () => {
    addItem({
      product_id: row.id,
      variant_id: null,
      name: row.name,
      variant_name: null,
      price: row.price,
      base_price: row.price,
      quantity: 1,
      image_url: row.image,
    });
    trackPixel("AddToCart", pixelContentsFromItems([{ product_id: row.id, price: row.price, quantity: 1 }]));
  };
  const earlyTap = useEarlyTap(add);

  if (row.soldOut) {
    return <span className="font-bk-body text-xs font-semibold text-bk-ink-soft">{menuString("sold_out", locale)}</span>;
  }
  if (row.byVariant) {
    return (
      <StoreLink
        href={row.href}
        aria-label={row.name}
        className={cn("grid size-10 place-items-center rounded-full bg-bk-ink text-bk-surface", PRESSABLE)}
      >
        <MaterialIcon name="chevron_left" className={cn("text-xl", !readsRtl(locale) && "rotate-180")} />
      </StoreLink>
    );
  }
  if (qty === 0) {
    return (
      <button
        type="button"
        data-menu-add={row.id}
        {...earlyTap}
        aria-label={menuString("add", locale, { name: row.name })}
        onClick={add}
        className={cn("grid size-10 place-items-center rounded-full bg-bk-ink text-bk-surface", PRESSABLE)}
      >
        <MaterialIcon name="add" className="text-xl" />
      </button>
    );
  }
  return (
    <span data-menu-stepper={row.id} dir="ltr" className="flex h-10 items-center rounded-full bg-bk-primary/15 text-bk-ink">
      <button
        type="button"
        aria-label={menuString("less", locale, { name: row.name })}
        onClick={() => updateQuantity(row.id, null, qty - 1)}
        className={cn("h-10 w-9 font-bk-body text-lg font-bold", PRESSABLE)}
      >
        −
      </button>
      <b aria-live="polite" className="min-w-4 text-center font-bk-body text-sm font-bold tabular-nums">
        <QuantityNumber value={qty} />
      </b>
      <button type="button" aria-label={menuString("more", locale, { name: row.name })} onClick={add} className={cn("h-10 w-9 font-bk-body text-lg font-bold", PRESSABLE)}>
        +
      </button>
    </span>
  );
}

function Row({ row, locale }: { row: MenuRow; locale: LocaleCode }) {
  // The document is LTR in every locale, so the row runs the reading way by
  // class: photo on the reading side, the add button at the far end.
  const rtl = readsRtl(locale);
  return (
    <div
      data-menu-row={row.id}
      data-sold-out={row.soldOut ? "true" : undefined}
      className={cn(
        "group mt-3 flex items-center gap-3.5 rounded-[1.75rem] bg-bk-surface-alt p-2.5",
        rtl && "flex-row-reverse",
        row.soldOut && "opacity-55 grayscale",
      )}
    >
      {row.image && (
        <StoreLink href={row.href} tabIndex={-1} aria-hidden className="relative size-[116px] flex-none overflow-hidden rounded-[1.25rem]">
          <Image
            src={row.image}
            alt=""
            fill
            sizes="116px"
            unoptimized={!isOptimizableImageHost(row.image)}
            className="object-cover transition-transform duration-700 group-active:scale-105"
          />
        </StoreLink>
      )}
      <div className="min-w-0 flex-1 leading-normal">
        <StoreLink href={row.href} data-i18n-field className="block font-bk-display text-[19px] font-bold text-bk-ink">
          {row.name}
        </StoreLink>
        {row.line && (
          <span data-i18n-field className="line-clamp-2 block font-bk-body text-[12.5px] text-bk-ink-soft">
            {row.line}
          </span>
        )}
        <span className={cn("mt-2 flex items-center justify-between gap-2", rtl && "flex-row-reverse")}>
          <Price amount={row.price} locale={locale} />
          <QuickAdd row={row} locale={locale} />
        </span>
      </div>
    </div>
  );
}

export function MenuListClient({
  groups,
  boxTab,
  locale,
}: {
  groups: MenuGroup[];
  /** Label of the tab to the box builder; "" when the store sells no box. */
  boxTab: string;
  locale: LocaleCode;
}) {
  const headerOffset = useHeaderOffset();
  const tabsRef = useRef<HTMLElement>(null);
  // The box tab shows only when a box builder is on the page with it.
  const [hasBuilder, setHasBuilder] = useState(false);
  useEffect(() => {
    setHasBuilder(boxTab !== "" && document.getElementById(BOX_BUILDER_ANCHOR) !== null);
  }, [boxTab]);
  const tabs = [...(hasBuilder ? [{ id: BOX_BUILDER_ANCHOR, name: boxTab }] : []), ...groups.map((g) => ({ id: `menu-${g.id}`, name: g.name }))];
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const tabIds = tabs.map((t) => t.id).join(" ");

  // The tab of the section at the top of the screen lights up as it scrolls.
  useEffect(() => {
    const targets = tabIds
      .split(" ")
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0) return;
    const top = headerOffset + (tabsRef.current?.offsetHeight ?? 0) + 16;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const first = visible[0];
        if (first) setActive(first.target.id);
      },
      { rootMargin: `-${top}px 0px -55% 0px` },
    );
    for (const el of targets) observer.observe(el);
    return () => observer.disconnect();
  }, [tabIds, headerOffset]);

  // Keep the lit tab in the middle of the bar. Measured on screen and
  // scrolled by the difference, which holds in either reading direction
  // (a right-to-left bar counts its scroll position the other way).
  useEffect(() => {
    const bar = tabsRef.current;
    const tab = bar?.querySelector<HTMLElement>(`[data-menu-tab="${active}"]`);
    if (!bar || !tab) return;
    const barBox = bar.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    const delta = tabBox.left + tabBox.width / 2 - (barBox.left + barBox.width / 2);
    bar.scrollBy({ left: delta, behavior: calm() ? "auto" : "smooth" });
  }, [active]);

  const jump = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    setActive(id);
    const y = el.getBoundingClientRect().top + window.scrollY - headerOffset - (tabsRef.current?.offsetHeight ?? 0) - 12;
    window.scrollTo({ top: y, behavior: calm() ? "auto" : "smooth" });
  };

  return (
    <div data-menu-list id="menu" className="scroll-mt-24 pb-bk-lg">
      {tabs.length > 1 && (
        <nav
          ref={tabsRef}
          aria-label={menuString("sections", locale)}
          data-menu-tabs
          className={cn(
            // As wide as the menu under it on a wide screen, not the page.
            "sticky z-20 mx-3.5 mt-bk-md flex gap-1.5 overflow-x-auto rounded-full bg-bk-surface/80 p-1.5 shadow-bk-card backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-auto md:max-w-3xl",
            // The reader's direction, so the first tab sits on the right in
            // Arabic and the rest scroll in from the left. A reversed row
            // would push its overflow past the start of the scroll, where
            // no swipe can reach it.
            readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]",
          )}
          style={{ top: headerOffset + 8 }}
        >
          {tabs.map((t) => {
            const on = t.id === active;
            return (
              <button
                key={t.id}
                type="button"
                data-menu-tab={t.id}
                aria-pressed={on}
                onClick={() => jump(t.id)}
                className={cn(
                  // Shared out across a phone's bar; their own width on a
                  // wide one, so two tabs are not each half the menu.
                  "h-[38px] flex-[1_0_auto] whitespace-nowrap rounded-full px-3.5 font-bk-body text-[13.5px] font-semibold transition-colors duration-300 md:flex-none md:px-5",
                  on ? "bg-bk-primary text-bk-on-primary" : "text-bk-ink",
                )}
              >
                {t.name}
              </button>
            );
          })}
        </nav>
      )}
      {groups.map((g) => (
        <section key={g.id} id={`menu-${g.id}`} data-menu-group={g.id} className="px-bk-md pt-bk-lg">
          <div className="mx-auto max-w-3xl">
            <h2 className="font-bk-display text-3xl font-black text-bk-ink text-balance">{g.name}</h2>
            {g.description && <p className="mt-1 font-bk-body text-[15px] leading-relaxed text-bk-ink-soft">{g.description}</p>}
            {g.rows.map((row) => (
              <Row key={row.id} row={row} locale={locale} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
