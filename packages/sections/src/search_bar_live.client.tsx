"use client";

import { useEffect, useRef, useState } from "react";
import type { SectionRenderContext } from "./_types";
import type { Props } from "./search_bar_live";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { useCartBump } from "./helpers/cart-bump";
import { CATALOG_GRID_SELECTOR, useCatalogQuery } from "./helpers/catalog-query";
import { MaterialIcon } from "./helpers/primitives";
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

export function SearchBarLiveRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const base = useStoreBase();
  const pageQuery = useCatalogQuery((s) => s.query);
  const setPageQuery = useCatalogQuery((s) => s.setQuery);
  const [text, setText] = useState(pageQuery);
  const barRef = useRef<HTMLDivElement>(null);
  const scrolledFor = useRef(false);

  // The grid may restore `?q=` after mount; show what it restored.
  useEffect(() => {
    setText((current) => (current === "" ? pageQuery : current));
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
  const names = ctx.categories.map((c) => c.name.trim()).filter(Boolean).slice(0, 6);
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
    if (!ctx.products_partial && document.querySelector(CATALOG_GRID_SELECTOR)) {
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
      <div className="mx-auto flex max-w-3xl items-center gap-bk-xs">
        <form role="search" onSubmit={onSubmit} className="relative min-w-0 flex-1">
          <span
            className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2"
            style={{ color: "var(--bk-ink-soft, rgb(14 20 32 / 0.6))" }}
          >
            <MaterialIcon name="search" className="block text-2xl" />
          </span>
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            data-search-live-input
            value={text}
            onChange={(e) => onType(e.target.value)}
            placeholder={hint}
            aria-label={souqString("search", locale)}
            className="h-12 w-full border py-3 pe-11 ps-12 font-bk-body text-base outline-none focus-visible:ring-2 focus-visible:ring-bk-primary"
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
                "absolute end-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full",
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
                  "absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-bk-body text-[11px] font-bold tabular-nums",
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
