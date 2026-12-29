"use client";
// =====================================================================
// CatalogGrid — the full-catalogue controls
// =====================================================================
// A chip rail, a sort control, a price split, and load-more, over the
// products already on the page. Filtering is client-side because the
// whole catalogue is already loaded; there is nothing to fetch and so
// nothing to spin on.
//
// Design: the products are the content, so every control is quiet.
// `--bk-primary` (the brand yellow) is deliberately NOT used here — it
// belongs to buying. Spending it on filter chips would dilute the one
// colour that means "act". An active chip is brand ink; an inactive one
// is a hairline outline.
// =====================================================================

import { Fragment, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { resolveI18n } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import type { Category, Product } from "../types";
import { applyCatalog, matchesNeed, priceSplitFrom, SORTS } from "./catalog-filter";
import { filterByQuery } from "./product-search";
import type { CatalogSort } from "./catalog-filter";
import { buildFacets, matchesFacets, type FacetId } from "./attribute-facets";
import { formatPrice, formatProducts } from "./format";
import { cn, PRESSABLE } from "./utils";
import { MaterialIcon } from "./primitives";
import { useCatalogQuery } from "./catalog-query";
import { SearchWish } from "./search-wish.lazy";
import { StoreLink } from "./store-context";
import { readsRtl } from "./reading";
import { useGlidingCards } from "./use-gliding-cards";

const SORT_LABELS: Record<CatalogSort, Record<LocaleCode, string>> = {
  bestsellers: { ar: "الأكثر مبيعاً", en: "Best selling", ku: "زۆرترین فرۆش" },
  price_asc: { ar: "الأرخص أولاً", en: "Price: low to high", ku: "هەرزانترین سەرەتا" },
  price_desc: { ar: "الأغلى أولاً", en: "Price: high to low", ku: "گرانترین سەرەتا" },
  newest: { ar: "الأحدث", en: "Newest", ku: "نوێترین" },
};

const T = {
  all: { ar: "الكل", en: "All", ku: "هەموو" },
  clear: { ar: "مسح الفلاتر", en: "Clear filters", ku: "فلتەرەکان بسڕەوە" },
  more: { ar: "شوف أكثر", en: "Show more", ku: "زیاتر ببینە" },
  under: { ar: "أقل من", en: "Under", ku: "کەمتر لە" },
  over: { ar: "وأكثر", en: "and up", ku: "و زیاتر" },
  sort: { ar: "ترتيب", en: "Sort", ku: "ڕیزکردن" },
  search: { ar: "دوّر على منتج", en: "Find a product", ku: "بەدوای بەرهەمێکدا بگەڕێ" },
  search_clear: { ar: "مسح البحث", en: "Clear search", ku: "گەڕانەکە بسڕەوە" },
  no_match: {
    ar: "ما لكينا منتج بهذا الاسم. جرّب كلمة أقصر.",
    en: "Nothing by that name. Try a shorter word.",
    ku: "هیچ بەرهەمێکمان بەم ناوە نەدۆزییەوە. وشەیەکی کورتتر تاقی بکەرەوە.",
  },
  /** A sample or one category cannot say what the store lacks. */
  no_match_here: {
    ar: "ما لكيناه هنا، يمكن موجود بباقي المتجر.",
    en: "Not here. It may be in the rest of the store.",
    ku: "لێرە نەماندۆزییەوە، لەوانەیە لە شوێنێکی تری فرۆشگادا هەبێت.",
  },
  all_products: { ar: "شوف كل المنتجات", en: "All products", ku: "هەموو بەرهەمەکان ببینە" },
  ask_us: { ar: "اسألنا", en: "Ask us", ku: "لێمان بپرسە" },
  price: { ar: "السعر", en: "Price", ku: "نرخ" },
  empty: {
    ar: "ما لكينا منتجات بهذا الفلتر.",
    en: "No products match this filter.",
    ku: "هیچ بەرهەمێکمان بەم فلتەرە نەدۆزییەوە.",
  },
  /** Progress under the reveal control: "12 من 43". */
  shown_of: {
    ar: "معروض {shown} من {total}",
    en: "Showing {shown} of {total}",
    ku: "{shown} لە {total} پیشان دراوە",
  },
  more_tile_kicker: { ar: "بعدهم أكثر", en: "More to see", ku: "هێشتا زیاتر هەیە" },
  more_tile_note: { ar: "منتج ثاني بانتظارك", en: "more products waiting", ku: "بەرهەمی تر چاوەڕێتن" },
  filter: { ar: "فلتر", en: "Filter", ku: "فلتەر" },
  in_stock: { ar: "متوفر هسه", en: "In stock now", ku: "ئێستا هەیە" },
  clear_all: { ar: "امسح البحث والفلاتر", en: "Clear search and filters", ku: "گەڕان و فلتەرەکان بسڕەوە" },
  /** A capped list cannot answer for the store: hand over to /search. */
  search_all: {
    ar: "شوف كل النتائج عن «{q}»",
    en: "See every result for “{q}”",
    ku: "هەموو ئەنجامەکانی «{q}» ببینە",
  },
  filter_title: { ar: "فلتر المنتجات", en: "Filter products", ku: "فلتەری بەرهەمەکان" },
  close: { ar: "إغلاق", en: "Close", ku: "داخستن" },
  /** The sheet's primary action carries the live yield: «اعرض 12 منتج». */
  show_results: { ar: "اعرض {label}", en: "Show {label}", ku: "{label} پیشان بدە" },
} as const;

function t(key: keyof typeof T, locale: LocaleCode): string {
  return T[key][locale];
}

/** Identity of the current view. When it changes, paging starts over. */
function viewKey(
  categoryId: string | null,
  sort: CatalogSort,
  price: "under" | "over" | null,
  pageSize: number,
  query: string,
  facets: ReadonlySet<FacetId>,
): string {
  return `${categoryId ?? ""}|${sort}|${price ?? ""}|${pageSize}|${query}|${[...facets].sort().join(",")}`;
}

function chipStyle(active: boolean): CSSProperties {
  return active
    ? {
        backgroundColor: "var(--bk-ink, #1a1a1a)",
        color: "var(--bk-surface, #ffffff)",
        borderColor: "var(--bk-ink, #1a1a1a)",
        borderRadius: "var(--bk-radius-pill, 9999px)",
      }
    : {
        backgroundColor: "transparent",
        color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))",
        borderColor: "var(--bk-divider, rgb(26 26 26 / 0.15))",
        borderRadius: "var(--bk-radius-pill, 9999px)",
      };
}

function Chip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border px-4 py-2 font-body text-sm font-semibold",
        PRESSABLE,
      )}
      style={chipStyle(active)}
    >
      {/* The document is LTR: a label that starts with a price
          («45,000 د.ع وأكثر») takes its direction from its own words. */}
      <span data-i18n-field>{label}</span>
      {count != null && (
        <span className="text-xs font-medium tabular-nums opacity-60">
          <bdi>{count}</bdi>
        </span>
      )}
    </button>
  );
}

/**
 * One product and the card already rendered for it.
 *
 * The card arrives as a rendered element rather than a render function: this
 * is a client component, and a function prop cannot cross the server/client
 * boundary — React throws "Functions cannot be passed directly to Client
 * Components". Passing elements keeps card rendering with the page, so the
 * catalogue never forks the card design, and every card stays a server
 * component.
 */
export interface CatalogItem {
  product: Product;
  card: ReactNode;
}

/** The catalogue's own grid: 2 across on phones, 4 on lg, 5 on xl. */
const CATALOG_GRID =
  "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
/** On computer screens the "more" tile spans what is left of its row, so
 *  the last row of a page ends flush instead of with empty cells (literal
 *  classes: Tailwind only builds what it can read). */
const MORE_SPAN_LG4 = ["lg:col-span-4", "lg:col-span-1", "lg:col-span-2", "lg:col-span-3"] as const;
const MORE_SPAN_XL5 = ["xl:col-span-5", "xl:col-span-1", "xl:col-span-2", "xl:col-span-3", "xl:col-span-4"] as const;
/** With the category panel beside it (lg), the catalogue's grid is one
 *  column narrower: 3 on lg, 4 on xl. */
const CATALOG_GRID_PANEL =
  "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4";
const MORE_SPAN_LG3 = ["lg:col-span-3", "lg:col-span-1", "lg:col-span-2"] as const;
const MORE_SPAN_XL4 = ["xl:col-span-4", "xl:col-span-1", "xl:col-span-2", "xl:col-span-3"] as const;

export function CatalogGrid({
  items,
  categories,
  categoryProductIds,
  locale,
  pageSize = 12,
  showSearch = false,
  showFacets = false,
  queryFromPage = false,
  stockChip = false,
  stickyRail = false,
  partial = false,
  oneCategory = false,
  initialQuery = "",
  wish,
  toolbar = true,
  sortable = true,
  gridClassName = CATALOG_GRID,
}: {
  items: CatalogItem[];
  categories: Category[];
  categoryProductIds?: Record<string, string[]>;
  locale: LocaleCode;
  pageSize?: number;
  /** Opt-in: a store with a handful of products does not need a search box. */
  showSearch?: boolean;
  /**
   * Opt-in: one chip row per merchant-defined filterable attribute, built
   * from what the loaded products actually carry. Renders nothing when no
   * product has a filterable attribute value.
   */
  showFacets?: boolean;
  /**
   * Read the search text from the page's sticky search bar
   * (`search_bar_live`) instead of a field of its own. The grid's own
   * search box is not drawn in this mode.
   */
  queryFromPage?: boolean;
  /** A «متوفر هسه» chip right after «الكل»: real stock only. */
  stockChip?: boolean;
  /** Keep the chip rail on screen under the sticky search bar. */
  stickyRail?: boolean;
  /**
   * The items are a sample of the store (the home page loads a few), so a
   * search here offers the full results page instead of a count that only
   * describes the sample.
   */
  partial?: boolean;
  /** The items are one category's: a search with no match here offers the
   *  rest of the store. */
  oneCategory?: boolean;
  /** What the /search page was asked for, so its first paint already answers
   *  it instead of showing the whole catalogue until the scripts are ready. */
  initialQuery?: string;
  /**
   * The shop takes requests, and the items are the whole store: a search it
   * cannot answer offers what is close and a place to say what is wanted.
   */
  wish?: { tenantId: string; whatsapp: string | null; nearSizes?: string };
  /** Draw the chips, sort and filter controls. Off, the grid still answers
   *  the page's search and need tiles (Beauty), with nothing of its own. */
  toolbar?: boolean;
  /** Offer the list in another order. One product has none. */
  sortable?: boolean;
  /** The cards' grid. By default two across on a phone, up to five on a
   *  wide screen; Showroom's big pieces take one, then two. */
  gridClassName?: string;
}) {
  const allProducts = useMemo(() => items.map((i) => i.product), [items]);
  const cardById = useMemo(
    () => new Map(items.map((i) => [i.product.id, i.card])),
    [items],
  );
  // The URL carries the category's slug so a shared link reads as the
  // category it opens. State holds that handle and the id is derived, which
  // keeps both effects below independent of `categories`.
  const [categoryHandle, setCategoryHandle] = useState<string | null>(null);
  const [sort, setSort] = useState<CatalogSort>("bestsellers");
  const [price, setPrice] = useState<"under" | "over" | null>(null);
  const [localQuery, setLocalQuery] = useState(initialQuery);
  const pageQuery = useCatalogQuery((st) => st.query);
  const setPageQuery = useCatalogQuery((st) => st.setQuery);
  // In page mode the local text is only the first paint's; the effect below
  // hands it to the page.
  const query = queryFromPage ? pageQuery || localQuery : localQuery;
  const setQuery = queryFromPage ? setPageQuery : setLocalQuery;
  const [inStockOnly, setInStockOnly] = useState(false);
  const [selectedFacets, setSelectedFacets] = useState<ReadonlySet<FacetId>>(
    () => new Set(),
  );
  const cardsRef = useRef<HTMLDivElement>(null);
  const { remember } = useGlidingCards(cardsRef);
  const [shown, setShown] = useState(pageSize);
  const [shownFor, setShownFor] = useState(() =>
    viewKey(null, "bestsellers", null, pageSize, "", new Set()),
  );

  // Facets come from the whole loaded catalogue, so an option never vanishes
  // because another control narrowed the list. Every control below then
  // works on the facet-narrowed set, which keeps each chip's count equal to
  // what it yields.
  const facets = useMemo(
    () => (showFacets ? buildFacets(allProducts, locale) : []),
    [showFacets, allProducts, locale],
  );
  // A need tile above the grid (`need_tiles`) narrows the whole catalogue
  // first, like a facet: every chip count below then describes the need.
  const pageNeed = useCatalogQuery((st) => st.need);
  const setPageNeed = useCatalogQuery((st) => st.setNeed);
  const need = queryFromPage ? pageNeed : null;
  const products = useMemo(
    () =>
      allProducts.filter(
        (p) =>
          (selectedFacets.size === 0 || matchesFacets(p, selectedFacets, facets)) &&
          (need === null || matchesNeed(p, need, categoryProductIds)),
      ),
    [allProducts, selectedFacets, facets, need, categoryProductIds],
  );
  const toggleFacet = (id: FacetId) =>
    setSelectedFacets((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const categoryId = useMemo(() => {
    if (!categoryHandle) return null;
    const match = categories.find(
      (c) => c.slug === categoryHandle || c.id === categoryHandle,
    );
    return match?.id ?? null;
  }, [categoryHandle, categories]);
  /** What a chip puts in the URL: its slug, or its id when it has none. */
  const handleOf = (c: Category) => c.slug ?? c.id;

  // Read state back out of the URL on mount so a filtered view survives a
  // share, a reload, and — the one that matters on mobile — the back button
  // after tapping into a product.
  //
  // This has to be an effect. `window` does not exist on the server, and
  // seeding the initial state from the URL during the first client render
  // would produce markup the server never sent, which is a hydration break.
  const [addressRead, setAddressRead] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search);
    const cat = q.get("cat");
    const s = q.get("sort") as CatalogSort | null;
    const pr = q.get("price");
    if (cat) setCategoryHandle(cat);
    if (s && (SORTS as readonly string[]).includes(s)) setSort(s);
    if (pr === "under" || pr === "over") setPrice(pr);
    const search = q.get("q");
    if (queryFromPage) {
      if (search) useCatalogQuery.getState().setQuery(search);
      setLocalQuery("");
    } else if (search) setLocalQuery(search);
    if (q.get("stock") === "1") setInStockOnly(true);
    const attrs = q.getAll("attr");
    if (attrs.length > 0) setSelectedFacets(new Set(attrs));
    setAddressRead(true);
  }, [queryFromPage]);

  // Written only once it has been read, and only when it changes. A page with no
  // loading screen, like a home page, starts all at once when it is the first
  // one opened, and this list's effects then run before Next.js has wrapped
  // `replaceState`: a write that early erases what Next.js keeps in the history
  // entry, and going back to the page changes the address and nothing else.
  useEffect(() => {
    if (!addressRead) return;
    const q = new URLSearchParams(window.location.search);
    const before = q.toString();
    categoryHandle ? q.set("cat", categoryHandle) : q.delete("cat");
    sort === "bestsellers" ? q.delete("sort") : q.set("sort", sort);
    price ? q.set("price", price) : q.delete("price");
    query.trim() ? q.set("q", query.trim()) : q.delete("q");
    inStockOnly ? q.set("stock", "1") : q.delete("stock");
    q.delete("attr");
    for (const id of selectedFacets) q.append("attr", id);
    const next = q.toString();
    if (next === before) return;
    window.history.replaceState(
      null,
      "",
      next ? `${window.location.pathname}?${next}` : window.location.pathname,
    );
  }, [addressRead, categoryHandle, sort, price, query, selectedFacets, inStockOnly]);

  // The split has to divide the set the shopper is looking at, not the shop.
  // A search that leaves two perfumes cannot be halved at the catalogue's
  // median — one side of it would be empty, which is a control that does
  // nothing. `priceSplitFrom` already returns null in that case; it just has
  // to be asked about the right list.
  const searched = useMemo(
    () => (query.trim() ? filterByQuery(products, query, locale) : products),
    [products, query, locale],
  );
  const threshold = useMemo(
    () => priceSplitFrom(searched.map((p) => p.price)),
    [searched],
  );

  const visible = useMemo(
    () =>
      applyCatalog(products, {
        sort,
        categoryId,
        categoryProductIds,
        price,
        threshold,
        query,
        locale,
        inStockOnly,
      }),
    [products, sort, categoryId, categoryProductIds, price, threshold, query, locale, inStockOnly],
  );

  // Every chip's count is produced by the SAME function that builds the
  // list, so a chip can never advertise a number it does not then yield.
  const chips = useMemo(() => {
    const base = { categoryProductIds, price, threshold, query, locale, inStockOnly };
    return categories
      .map((c) => ({
        id: c.id,
        handle: handleOf(c),
        label: c.name,
        count: applyCatalog(products, { ...base, categoryId: c.id }).length,
      }))
      // A chip that opens onto nothing is worse than no chip.
      .filter((c) => c.count > 0);
  }, [categories, products, categoryProductIds, price, threshold, query, locale, inStockOnly]);

  /**
   * Each price band's real yield, from the same function as the list. A band
   * that would show nothing is not offered — the rule the category chips
   * already follow.
   */
  const priceCounts = useMemo(() => {
    const base = { categoryProductIds, categoryId, threshold, query, locale, inStockOnly };
    return {
      under: applyCatalog(products, { ...base, price: "under" as const }).length,
      over: applyCatalog(products, { ...base, price: "over" as const }).length,
    };
  }, [products, categoryProductIds, categoryId, threshold, query, locale, inStockOnly]);
  const showPriceSplit =
    threshold != null && priceCounts.under > 0 && priceCounts.over > 0;

  const allCount = useMemo(
    () =>
      applyCatalog(products, { categoryProductIds, price, threshold, query, locale, inStockOnly })
        .length,
    [products, categoryProductIds, price, threshold, query, locale, inStockOnly],
  );
  /** What «متوفر هسه» would yield, from the same function as the list. */
  const stockCount = useMemo(
    () =>
      stockChip
        ? applyCatalog(products, {
            categoryProductIds,
            categoryId,
            price,
            threshold,
            query,
            locale,
            inStockOnly: true,
          }).length
        : 0,
    [stockChip, products, categoryProductIds, categoryId, price, threshold, query, locale],
  );

  // A changed filter must start at page one — showing page two of a list the
  // shopper has not seen page one of is worse than no paging at all. Adjusted
  // during render, not in an effect: an effect would paint the stale page
  // first and then throw it away.
  const key = `${viewKey(
    categoryId,
    sort,
    price,
    pageSize,
    query.trim(),
    selectedFacets,
  )}|${inStockOnly ? "stock" : ""}|${need?.id ?? ""}`;
  if (shownFor !== key) {
    setShownFor(key);
    setShown(pageSize);
  }

  // Facets and the price split live in one sheet behind «فلتر» instead of a
  // stack of chip rails over the grid: on a phone those rails pushed every
  // perfume below the first screen. The badge counts what is narrowing the
  // list from inside the sheet, so a closed sheet never hides a live filter.
  const sheetRef = useRef<HTMLDialogElement | null>(null);
  const sheetFilterCount = selectedFacets.size + (price !== null ? 1 : 0);
  const hasSheet = facets.length > 0 || showPriceSplit;
  const openSheet = () => sheetRef.current?.showModal();
  const closeSheet = () => sheetRef.current?.close();

  const filtered =
    categoryId !== null ||
    price !== null ||
    query.trim() !== "" ||
    inStockOnly ||
    need !== null ||
    selectedFacets.size > 0;
  const words = query.trim();
  const searchAllHref =
    (partial || oneCategory) && words ? `/search?q=${encodeURIComponent(words)}` : null;
  // Nothing in the whole store goes by that name, whatever the filters say.
  const missing =
    wish !== undefined &&
    words !== "" &&
    visible.length === 0 &&
    filterByQuery(allProducts, words, locale).length === 0;

  const clearAll = () => {
    setCategoryHandle(null);
    setPrice(null);
    setSelectedFacets(new Set());
    setInStockOnly(false);
    setQuery("");
    if (queryFromPage) setPageNeed(null);
  };
  const page = visible.slice(0, shown);
  // Computer screens (lg): the category chips leave the top of the page for
  // a panel at the reading side's start (right in Arabic) that stays in
  // view, and the cards take the rest. Only for the catalogue's own grid,
  // and only when the store has categories to list, whatever the search
  // leaves of them: the search box must not move while the shopper types.
  const hasCategories = useMemo(
    () => categories.some((c) => applyCatalog(allProducts, { categoryProductIds, categoryId: c.id }).length > 0),
    [categories, allProducts, categoryProductIds],
  );
  const sidePanel = toolbar && hasCategories && gridClassName === CATALOG_GRID;
  const cardsGrid = sidePanel ? CATALOG_GRID_PANEL : gridClassName;
  const moreSpan = sidePanel
    ? [MORE_SPAN_LG3[(3 - (page.length % 3)) % 3], MORE_SPAN_XL4[(4 - (page.length % 4)) % 4]]
    : gridClassName === CATALOG_GRID
      ? [MORE_SPAN_LG4[(4 - (page.length % 4)) % 4], MORE_SPAN_XL5[(5 - (page.length % 5)) % 5]]
      : null;
  const main = sidePanel ? "lg:col-start-2" : undefined;

  return (
    // The document is LTR in every locale: in Arabic the whole catalogue
    // reads right to left by its own direction (count and chips start on
    // the right, the rail scrolls from there, the first card is top right).
    <div
      data-catalog-grid
      className={
        cn(
          readsRtl(locale) && "[direction:rtl]",
          sidePanel && "lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-x-10",
        ) || undefined
      }
    >
      {/* Controls. Quiet by design — the grid below is the content. */}
      {toolbar && (
      <div data-catalog-tools="" className={cn("mb-bk-md flex flex-col gap-3", sidePanel && "lg:contents")}>
        {showSearch && !queryFromPage && (
          <div className={cn("relative", sidePanel && "lg:col-start-2", sidePanel && (missing ? "lg:mb-bk-md" : "lg:mb-3"))}>
            {/* The glyph is what makes an empty rounded box read as a search
                field rather than a blank input. Faint on purpose: the
                perfumes are the content. */}
            <span
              className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2"
              style={{ color: "var(--bk-ink-faint, rgb(26 26 26 / 0.45))" }}
            >
              <MaterialIcon name="search" className="block text-xl" />
            </span>
            <input
              data-catalog-search
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search", locale)}
              aria-label={t("search", locale)}
              className="w-full border py-3 pe-12 ps-12 font-body text-base outline-none [&::-webkit-search-cancel-button]:hidden"
              style={{
                backgroundColor: "var(--bk-surface, #ffffff)",
                color: "var(--bk-ink, #1a1a1a)",
                borderColor: "var(--bk-divider, rgb(26 26 26 / 0.15))",
                borderRadius: "var(--bk-radius-pill, 9999px)",
                fontFamily: "var(--bk-font-body, inherit)",
              }}
            />
            {/* One clear for every browser: the native one (Chrome draws a
                blue cross) is hidden on the field above. */}
            {query !== "" && (
              <button
                type="button"
                data-catalog-search-clear
                onClick={() => setQuery("")}
                aria-label={t("search_clear", locale)}
                className={cn(
                  "absolute end-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full font-body text-lg leading-none",
                  PRESSABLE,
                )}
                style={{ color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))" }}
              >
                ×
              </button>
            )}
          </div>
        )}
        {/* No count, order or chips over a search that found nothing. */}
        <div className={cn("flex flex-wrap items-center justify-between gap-3", sidePanel && "lg:col-start-2 lg:mb-bk-md", missing && "hidden")}>
          {partial && searchAllHref ? (
            <StoreLink
              href={searchAllHref}
              data-catalog-search-all
              className={cn("inline-flex min-h-11 items-center font-body text-sm font-bold underline underline-offset-4", PRESSABLE)}
              style={{ color: "var(--bk-ink, #1a1a1a)" }}
            >
              {t("search_all", locale).replace("{q}", words)}
            </StoreLink>
          ) : (
            <span
              data-result-count
              data-i18n-field
              className="font-body text-sm tabular-nums"
              style={{ color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))" }}
            >
              {formatProducts(visible.length, locale)}
            </span>
          )}

          <div className="flex items-center gap-2">
            {hasSheet && (
              <button
                type="button"
                data-catalog-filter-open
                onClick={openSheet}
                aria-haspopup="dialog"
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 border px-4 font-body text-sm font-semibold",
                  PRESSABLE,
                )}
                style={chipStyle(sheetFilterCount > 0)}
              >
                <MaterialIcon name="tune" className="text-lg" />
                <span>{t("filter", locale)}</span>
                {sheetFilterCount > 0 && (
                  <span
                    data-catalog-filter-count
                    className="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold tabular-nums"
                    style={{
                      backgroundColor: "var(--bk-surface, #ffffff)",
                      color: "var(--bk-ink, #1a1a1a)",
                    }}
                  >
                    <bdi>{sheetFilterCount}</bdi>
                  </span>
                )}
              </button>
            )}
            {sortable && (
              <>
                <label
                  className="sr-only"
                  htmlFor="catalog-sort"
                >
                  {t("sort", locale)}
                </label>
                <select
                  id="catalog-sort"
                  data-catalog-sort
                  value={sort}
                  onChange={(e) => {
                    remember();
                    setSort(e.target.value as CatalogSort);
                  }}
                  className="min-h-11 border px-3 font-body text-sm font-semibold"
                  style={{
                    backgroundColor: "var(--bk-surface, #ffffff)",
                    color: "var(--bk-ink, #1a1a1a)",
                    borderColor: "var(--bk-divider, rgb(26 26 26 / 0.15))",
                    borderRadius: "var(--bk-radius-pill, 9999px)",
                    fontFamily: "var(--bk-font-body, inherit)",
                  }}
                >
                  {SORTS.map((s) => (
                    <option key={s} value={s}>
                      {SORT_LABELS[s][locale]}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>

        {/* Rail bleeds to the screen edge on mobile so chips scroll past the
            gutter; the first chip still lines up with the content. */}
        <div
          data-catalog-rail
          className={cn(
            "-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0",
            // Under the sticky search bar, which publishes its own height.
            stickyRail && "sticky top-[var(--bk-sticky-search-h,0px)] z-20 py-2",
            // The side panel: one chip per line, label at the start and
            // count at the end, staying in view under the store header.
            sidePanel &&
              "lg:sticky lg:top-28 lg:col-start-1 lg:row-span-6 lg:row-start-1 lg:flex-col lg:flex-nowrap lg:self-start lg:overflow-visible lg:py-0 lg:[&>button]:w-full lg:[&>button]:justify-between",
            missing && "hidden",
          )}
          style={stickyRail ? { backgroundColor: "var(--bk-surface, #ffffff)" } : undefined}
        >
          <Chip
            label={t("all", locale)}
            count={allCount}
            active={categoryId === null}
            onClick={() => {
              remember();
              setCategoryHandle(null);
            }}
          />
          {stockChip && stockCount > 0 && (
            <Chip
              label={t("in_stock", locale)}
              count={stockCount}
              active={inStockOnly}
              onClick={() => {
                remember();
                setInStockOnly((on) => !on);
              }}
            />
          )}
          {chips.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              count={c.count}
              active={categoryId === c.id}
              onClick={() => {
                remember();
                setCategoryHandle(categoryId === c.id ? null : c.handle);
              }}
            />
          ))}
        </div>

        {filtered && !missing && (
          <div className={cn("flex flex-wrap items-center gap-2", main)}>
            <button
              type="button"
              data-clear-filters
              onClick={() => {
                setCategoryHandle(null);
                setPrice(null);
                setSelectedFacets(new Set());
                setInStockOnly(false);
              }}
              className={cn("min-h-11 font-body text-sm underline underline-offset-4", PRESSABLE)}
              style={{ color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))" }}
            >
              {t("clear", locale)}
            </button>
          </div>
        )}

        {hasSheet && (
          // Native <dialog> + showModal(): focus is trapped and returned,
          // Escape closes, and the page behind is inert — no hand-rolled
          // focus code. Clicking the backdrop (the dialog element itself,
          // outside the panel) closes it too.
          <dialog
            ref={sheetRef}
            data-catalog-filter-sheet
            aria-labelledby="catalog-filter-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeSheet();
            }}
            className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-hidden p-0 backdrop:bg-black/30 sm:m-auto sm:max-w-lg"
            style={{
              backgroundColor: "var(--bk-surface, #ffffff)",
              color: "var(--bk-ink, #1a1a1a)",
              borderTopLeftRadius: "var(--bk-radius-card, 1.5rem)",
              borderTopRightRadius: "var(--bk-radius-card, 1.5rem)",
            }}
          >
            <div className="flex max-h-[85dvh] flex-col">
              <div
                className="flex items-center justify-between border-b px-5 py-3"
                style={{ borderColor: "var(--bk-divider, rgb(26 26 26 / 0.1))" }}
              >
                <h2
                  id="catalog-filter-title"
                  className="font-display text-lg font-bold"
                  style={{ fontFamily: "var(--bk-font-display, inherit)" }}
                >
                  {t("filter_title", locale)}
                </h2>
                <button
                  type="button"
                  data-catalog-filter-close
                  onClick={closeSheet}
                  aria-label={t("close", locale)}
                  className={cn("flex h-11 w-11 items-center justify-center rounded-full", PRESSABLE)}
                >
                  <MaterialIcon name="close" className="text-2xl" />
                </button>
              </div>

              <div className="flex flex-col gap-5 overflow-y-auto px-5 py-4">
                {/* One group per filterable attribute, in the merchant's own
                    order. Options within a group widen the list; groups
                    narrow it. */}
                {facets.map((facet) => (
                  <div
                    key={facet.key}
                    data-attribute-facet={facet.key}
                    className="flex flex-col gap-2"
                  >
                    <span
                      id={`catalog-facet-${facet.key}`}
                      className="font-body text-sm font-bold"
                    >
                      {facet.name}
                    </span>
                    <div
                      role="group"
                      aria-labelledby={`catalog-facet-${facet.key}`}
                      className="flex flex-wrap gap-2"
                    >
                      {facet.options.map((option) => (
                        <Chip
                          key={option.id}
                          label={option.label}
                          count={option.count}
                          active={selectedFacets.has(option.id)}
                          onClick={() => toggleFacet(option.id)}
                        />
                      ))}
                    </div>
                  </div>
                ))}

                {showPriceSplit && (
                  <div className="flex flex-col gap-2">
                    {/* Named, because a price chip and a category chip look
                        the same but mean different things. */}
                    <span data-price-label className="font-body text-sm font-bold">
                      {t("price", locale)}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Chip
                        label={`${t("under", locale)} ${formatPrice(threshold, locale)}`}
                        active={price === "under"}
                        onClick={() => setPrice(price === "under" ? null : "under")}
                      />
                      <Chip
                        label={`${formatPrice(threshold, locale)} ${t("over", locale)}`}
                        active={price === "over"}
                        onClick={() => setPrice(price === "over" ? null : "over")}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div
                className="flex items-center gap-3 border-t px-5 pb-[max(1rem,env(safe-area-inset-bottom,0px))] pt-3"
                style={{ borderColor: "var(--bk-divider, rgb(26 26 26 / 0.1))" }}
              >
                {sheetFilterCount > 0 && (
                  <button
                    type="button"
                    data-catalog-filter-reset
                    onClick={() => {
                      setPrice(null);
                      setSelectedFacets(new Set());
                    }}
                    className={cn("min-h-11 px-2 font-body text-sm font-semibold underline underline-offset-4", PRESSABLE)}
                  >
                    {t("clear", locale)}
                  </button>
                )}
                <button
                  type="button"
                  data-catalog-filter-apply
                  onClick={closeSheet}
                  className={cn("min-h-12 flex-1 font-display text-base font-bold", PRESSABLE)}
                  style={{
                    backgroundColor: "var(--bk-ink, #1a1a1a)",
                    color: "var(--bk-surface, #ffffff)",
                    borderRadius: "var(--bk-radius-pill, 9999px)",
                    fontFamily: "var(--bk-font-display, inherit)",
                  }}
                >
                  {t("show_results", locale)
                    .split("{label}")
                    .join(formatProducts(visible.length, locale))}
                </button>
              </div>
            </div>
          </dialog>
        )}
      </div>
      )}

      {missing ? (
        // Drawn for the LTR document, where its rows turn by themselves. The
        // wait for its code shows the answer, and keeps the search box (and
        // the keyboard) where they are. Beside the side panel's place it
        // starts where the search box does, not in the middle.
        <div className={cn("[direction:ltr]", main, sidePanel && (readsRtl(locale) ? "lg:[&>*]:mr-0" : "lg:[&>*]:ml-0"))}>
          <Suspense fallback={<p className="py-bk-lg text-center font-body text-sm text-bk-ink-soft">{t("no_match", locale)}</p>}>
            <SearchWish
              query={words}
              products={allProducts}
              emptyMessage={t("no_match", locale)}
              allProducts={{ label: t("all_products", locale), onPress: clearAll }}
              whatsapp={wish.whatsapp ? { href: `https://wa.me/${wish.whatsapp}`, label: t("ask_us", locale) } : null}
              tenantId={wish.tenantId}
              nearSizes={wish.nearSizes}
              locale={locale}
            />
          </Suspense>
        </div>
      ) : page.length === 0 ? (
        <div data-catalog-empty className={cn("flex flex-col items-center gap-3 py-bk-lg text-center", main)}>
          <p
            className="font-body text-sm"
            style={{ color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))" }}
          >
            {t(searchAllHref ? "no_match_here" : words ? "no_match" : "empty", locale)}
          </p>
          {searchAllHref && (
            <StoreLink
              href={searchAllHref}
              data-catalog-empty-search-all
              className={cn("inline-flex min-h-11 items-center px-5 font-display text-sm font-bold", PRESSABLE)}
              style={{
                backgroundColor: "var(--bk-ink, #1a1a1a)",
                color: "var(--bk-surface, #ffffff)",
                borderRadius: "var(--bk-radius-pill, 9999px)",
              }}
            >
              {t("search_all", locale).replace("{q}", words)}
            </StoreLink>
          )}
          {filtered && (
            <button
              type="button"
              data-catalog-clear-all
              onClick={clearAll}
              className={cn(
                "min-h-11 px-5 font-display text-sm font-bold",
                searchAllHref && "underline underline-offset-4",
                PRESSABLE,
              )}
              style={
                searchAllHref
                  ? { color: "var(--bk-ink, #1a1a1a)" }
                  : {
                      backgroundColor: "var(--bk-ink, #1a1a1a)",
                      color: "var(--bk-surface, #ffffff)",
                      borderRadius: "var(--bk-radius-pill, 9999px)",
                    }
              }
            >
              {t("clear_all", locale)}
            </button>
          )}
        </div>
      ) : (
        <div ref={cardsRef} className={cn(cardsGrid, main)}>
          {page.map((product) => (
            <Fragment key={product.id}>{cardById.get(product.id)}</Fragment>
          ))}
          {/* The reveal control lives IN the grid, shaped like the cards it
              sits beside, rather than as a lone button under everything.
              A shopper who has scrolled the shelf meets it where their eye
              already is, and it says how much is left rather than just
              "more". */}
          {shown < visible.length && (
            <button
              type="button"
              data-load-more
              onClick={() => setShown((n) => n + pageSize)}
              className={cn(
                "group flex h-full flex-col items-center justify-center gap-1 overflow-hidden text-center",
                moreSpan,
                PRESSABLE,
              )}
              style={{
                backgroundColor: "var(--bk-surface, #ffffff)",
                borderRadius: "var(--bk-radius-card, 1.5rem)",
                boxShadow:
                  "var(--bk-shadow-card, 0 8px 24px rgb(26 26 26 / 0.08))",
                minHeight: "12rem",
              }}
            >
              <span
                className="font-body text-[11px] font-semibold tracking-wide"
                style={{ color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))" }}
              >
                {t("more_tile_kicker", locale)}
              </span>
              <span
                data-remaining
                className="font-display text-3xl font-black leading-none tabular-nums"
                style={{
                  color: "var(--bk-ink, #1a1a1a)",
                  fontFamily: "var(--bk-font-display, inherit)",
                }}
              >
                <bdi>+{visible.length - page.length}</bdi>
              </span>
              <span
                className="px-3 font-body text-[11px]"
                style={{ color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))" }}
              >
                {t("more_tile_note", locale)}
              </span>
              <span
                className="mt-2 inline-flex items-center px-4 py-2 font-display text-sm font-bold"
                style={{
                  backgroundColor: "var(--bk-ink, #1a1a1a)",
                  color: "var(--bk-surface, #ffffff)",
                  borderRadius: "var(--bk-radius-pill, 9999px)",
                  fontFamily: "var(--bk-font-display, inherit)",
                }}
              >
                {t("more", locale)}
              </span>
            </button>
          )}
        </div>
      )}

      {shown < visible.length && (
        <p
          data-shown-of
          className={cn("mt-bk-md text-center font-body text-xs tabular-nums", main)}
          style={{ color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))" }}
        >
          {t("shown_of", locale)
            .split("{shown}")
            .join(String(page.length))
            .split("{total}")
            .join(String(visible.length))}
        </p>
      )}
    </div>
  );
}
