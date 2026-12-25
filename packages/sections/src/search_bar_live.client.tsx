"use client";

import { useEffect, useRef, useState } from "react";
import type { ClientSectionContext } from "./_types";
import type { Props } from "./search_bar_live";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { useCartBump } from "./helpers/cart-bump";
import { CATALOG_GRID_SELECTOR, useCatalogQuery } from "./helpers/catalog-query";
import { MaterialIcon } from "./helpers/primitives";
import { readsRtl } from "./helpers/reading";
import { souqString } from "./helpers/souq-strings";
import { StoreLink, useStoreBase } from "./helpers/store-context";
import { cn, PRESSABLE } from "./helpers/utils";

/** The pause after the last key before the grid filters. */
const DEBOUNCE_MS = 180;
/** How long each category name stays in the hint. */
const HINT_MS = 2600;

function prefersReducedMotion(): boolean {
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.querySelector("[data-bk-motion=reduce]") != null
  );
}

export function SearchBarLiveRender({
  props,
  ctx,
  hintNames,
  partial,
}: {
  props: Props;
  ctx: ClientSectionContext;
  /** The store's category names for the hint, read on the server. */
  hintNames: readonly string[];
  /** The page holds a capped sample of the store, not all of it. */
  partial: boolean;
}) {
  const locale = ctx.runtime.locale;
  // The document is LTR in every locale, so the bar flips by class: in
  // Arabic the field starts on the right, its glyph on the right, the clear
  // button and the cart on the left.
  const rtl = readsRtl(locale);
  const base = useStoreBase();
  const pageQuery = useCatalogQuery((s) => s.query);
  const setPageQuery = useCatalogQuery((s) => s.setQuery);
  // On /search the first paint already shows what was searched for.
  const [text, setText] = useState(pageQuery || (ctx.runtime.search_query ?? ""));
  const barRef = useRef<HTMLDivElement>(null);
  const scrolledFor = useRef(false);

  // The grid may restore `?q=` after mount, or empty the search for one of
  // its own buttons; show that. In between, the typed letters lead.
  const lastQuery = useRef(pageQuery);
  useEffect(() => {
    const emptied = pageQuery === "" && lastQuery.current !== "";
    lastQuery.current = pageQuery;
    setText((current) => (emptied || current === "" ? pageQuery : current));
  }, [pageQuery]);

  useEffect(() => {
    const handle = window.setTimeout(() => setPageQuery(text), DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [text, setPageQuery]);

  // The chip rail under the bar sticks right below it, so publish the
  // bar's real height rather than guessing one.
  useEffect(() => {
    const el = barRef.current;
    if (!el || !props.sticky) return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty("--bk-sticky-search-h", `${el.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--bk-sticky-search-h");
    };
  }, [props.sticky]);

  // The hint names the store's own categories, one at a time.
  const names = hintNames;
  const [hintIndex, setHintIndex] = useState(0);
  useEffect(() => {
    if (names.length < 2 || prefersReducedMotion()) return;
    const handle = window.setInterval(() => setHintIndex((i) => (i + 1) % names.length), HINT_MS);
    return () => window.clearInterval(handle);
  }, [names.length]);
  const hint =
    names.length > 0
      ? souqString("search_for", locale, { name: names[hintIndex % names.length] })
      : souqString("search", locale);

  const onType = (value: string) => {
    setText(value);
    // Bring the results up the first time the shopper starts typing, so
    // the grid they are filtering is what they see.
    if (value !== "" && !scrolledFor.current) {
      const grid = document.querySelector<HTMLElement>(CATALOG_GRID_SELECTOR);
      const barBottom = barRef.current?.getBoundingClientRect().bottom ?? 0;
      if (grid && grid.getBoundingClientRect().top > barBottom + 8) {
        const top = window.scrollY + grid.getBoundingClientRect().top - barBottom - 8;
        window.scrollTo({ top, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      }
      scrolledFor.current = true;
    }
    if (value === "") scrolledFor.current = false;
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = text.trim();
    // Filter in place only when the grid below holds the whole store; a
    // capped home list hands the search to the results page.
    if (!partial && document.querySelector(CATALOG_GRID_SELECTOR)) {
      setPageQuery(text);
      (document.activeElement as HTMLElement | null)?.blur();
      return;
    }
    if (q) window.location.assign(`${base}/search?q=${encodeURIComponent(q)}`);
  };

  const hydrated = useCartHydrated();
  const count = useCart((s) => s.getItemCount());
  const bumped = useCartBump();
  const shownCount = hydrated ? count : 0;

  return (
    <div
      ref={barRef}
      data-search-bar-live
      className="px-bk-md py-bk-xs"
      style={{ backgroundColor: "var(--bk-surface, #f2f4f8)" }}
    >
      <div className={cn("mx-auto flex max-w-6xl items-center gap-bk-xs", rtl && "flex-row-reverse")}>
        <form role="search" onSubmit={onSubmit} className="relative min-w-0 flex-1">
          <span
            className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2", rtl ? "right-4" : "left-4")}
            style={{ color: "var(--bk-ink-soft, rgb(14 20 32 / 0.6))" }}
          >
            <MaterialIcon name="search" className="block text-2xl" />
          </span>
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            data-search-live-input
            // The hint mixes Arabic with category names that may be Latin
            // («دوّر على Apple»); the field's own direction keeps them in order.
            dir={rtl ? "rtl" : "ltr"}
            value={text}
            onChange={(e) => onType(e.target.value)}
            placeholder={hint}
            aria-label={souqString("search", locale)}
            className={cn(
              "h-12 w-full border py-3 font-bk-body text-base outline-none focus-visible:ring-2 focus-visible:ring-bk-primary",
              // The clear button below is the only one: the browser's own
              // would sit beside it on desktop.
              "[&::-webkit-search-cancel-button]:hidden",
              rtl ? "pl-11 pr-12" : "pl-12 pr-11",
            )}
            style={{
              backgroundColor: "var(--bk-surface-alt, #ffffff)",
              color: "var(--bk-ink, #0e1420)",
              borderColor: "var(--bk-divider, rgb(14 20 32 / 0.08))",
              borderRadius: "var(--bk-radius-input, 1.125rem)",
            }}
          />
          {text !== "" && (
            <button
              type="button"
              data-search-live-clear
              onClick={() => {
                setText("");
                setPageQuery("");
                scrolledFor.current = false;
              }}
              aria-label={souqString("search_clear", locale)}
              className={cn(
                "absolute top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full",
                rtl ? "left-1.5" : "right-1.5",
                PRESSABLE,
              )}
              style={{ color: "var(--bk-ink-soft, rgb(14 20 32 / 0.6))" }}
            >
              <MaterialIcon name="close" className="text-xl" />
            </button>
          )}
        </form>
        {props.show_cart && (
          <StoreLink
            href="/cart"
            data-search-live-cart
            aria-label={`${souqString("open_cart", locale)} (${shownCount})`}
            className={cn("relative flex h-12 w-12 shrink-0 items-center justify-center", PRESSABLE)}
            style={{
              backgroundColor: "var(--bk-ink, #0e1420)",
              color: "var(--bk-surface-alt, #ffffff)",
              borderRadius: "var(--bk-radius-input, 1.125rem)",
            }}
          >
            <MaterialIcon name="shopping_cart" className="text-2xl" />
            {shownCount > 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-bk-body text-[11px] font-bold tabular-nums",
                  rtl ? "-left-1" : "-right-1",
                  "transition-transform duration-bk-fast motion-reduce:transition-none",
                  bumped && "scale-125",
                )}
                style={{ backgroundColor: "var(--bk-primary, #1f5bff)", color: "var(--bk-on-primary, #ffffff)" }}
              >
                {shownCount}
              </span>
            )}
          </StoreLink>
        )}
      </div>
    </div>
  );
}
