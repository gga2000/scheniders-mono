// =====================================================================
// variant-store — which variant of a product the shopper chose
// =====================================================================
// The variant picker (pdp_variants), the direct-order form, the buy box
// and add-to-cart are separate sections rendered from config; none of them
// can pass props to another. This tiny store is the wire between them:
// the picker writes, the buying sections read. Keyed by product id so two
// products on one page (e.g. a bump) never share a choice. Not persisted —
// a choice belongs to this page view.
//
// `pickers` counts mounted picker sections per product, so a buying section
// can render its own inline choice only when no picker is on the page. A
// section registers only while it actually shows options: a registered picker
// that renders nothing would hide the inline choice and leave the shopper
// with no way to pick. Each picker marks its options with
// `variantPickerAnchor(productId)` so a buying section can send the shopper
// there (`focusVariantPicker`) when they try to buy without choosing.
//
// A product with variants is bought as one of them: the checkout refuses a
// variant-less line for it and prices the line from the variant row. So
// nothing is ever chosen on the shopper's behalf — not the first option, not
// the only one. A silently chosen size is the variant version of a silently
// chosen governorate. Every section reads `needsVariant` and refuses to sell
// until the shopper has picked.
// =====================================================================

import { create } from "zustand";
import type { Product, ProductVariant } from "../types";

interface VariantState {
  selected: Record<string, string | null>;
  pickers: Record<string, number>;
  /** The photo of the colour the shopper is looking at, before a full
   *  choice is made (colour picked, size not yet). The gallery shows it. */
  preview: Record<string, string | null>;
  /** The shopper's picks per option name while they pick (the axes picker
   *  writes them, null for an option still without one), before every option
   *  is chosen. The fit preview follows the size picked; add-to-cart names
   *  the option still owed. */
  picks: Record<string, Record<string, string | null>>;
  select: (productId: string, variantId: string | null) => void;
  setPreview: (productId: string, imageUrl: string | null) => void;
  setPicks: (productId: string, picks: Record<string, string | null>) => void;
  registerPicker: (productId: string) => () => void;
}

export const useVariantStore = create<VariantState>()((set) => ({
  selected: {},
  pickers: {},
  preview: {},
  picks: {},
  select: (productId, variantId) =>
    set((s) => ({ selected: { ...s.selected, [productId]: variantId } })),
  setPreview: (productId, imageUrl) =>
    set((s) => ({ preview: { ...s.preview, [productId]: imageUrl } })),
  setPicks: (productId, picks) => set((s) => ({ picks: { ...s.picks, [productId]: picks } })),
  registerPicker: (productId) => {
    set((s) => ({ pickers: { ...s.pickers, [productId]: (s.pickers[productId] ?? 0) + 1 } }));
    return () =>
      set((s) => ({ pickers: { ...s.pickers, [productId]: Math.max(0, (s.pickers[productId] ?? 1) - 1) } }));
  },
}));

/** What the choice reads from a product: its id, its variants and its
 *  own stock. A section that holds a reduced product passes just these. */
export type VariantSource = Pick<Product, "id" | "variants" | "sold_by_variant" | "stock_quantity" | "reserved_quantity">;

/** Variants a shopper can actually pick: enabled, with a usable price. */
export function sellableVariants(product: VariantSource | null | undefined): ProductVariant[] {
  return (product?.variants ?? []).filter((v) => v && typeof v.id === "string");
}

export interface SelectedVariant {
  /** Every variant of the product (empty for a plain product). */
  variants: ProductVariant[];
  /** The one the shopper chose, or null until they choose. */
  variant: ProductVariant | null;
  /** True when the product is bought as one of its variants: it has some, or
   *  the catalogue flagged it (`sold_by_variant`) even if the list is absent. */
  soldByVariant: boolean;
  /** True while the product is sold by variant and none is chosen — the
   *  buying sections must not add or submit it in this state. */
  needsVariant: boolean;
  /** True when the product is sold by variant and none can be bought — every
   *  variant is out of stock, or the product has none to offer. The buying
   *  sections show it as sold out rather than asking for a choice that
   *  cannot be made. */
  soldOut: boolean;
  /** True when a picker section (pdp_variants, the buy box) is on the page
   *  for this product and showing its options. */
  pickerMounted: boolean;
  select: (variantId: string | null) => void;
}

/**
 * The shopper's choice for `product`. Never implicit: a product sold by
 * variant, even one with a single variant, waits for an explicit choice, and
 * the buying section asks for it.
 */
export function useSelectedVariant(product: VariantSource | null | undefined): SelectedVariant {
  const productId = product?.id ?? "";
  const variants = sellableVariants(product);
  const chosenId = useVariantStore((s) => s.selected[productId] ?? null);
  const pickerMounted = useVariantStore((s) => (s.pickers[productId] ?? 0) > 0);
  const select = useVariantStore((s) => s.select);
  const variant = variants.find((v) => v.id === chosenId) ?? null;
  const soldByVariant = variants.length > 0 || product?.sold_by_variant === true;
  const soldOut =
    soldByVariant && (product == null || !variants.some((v) => stockLeftFor(product, v) > 0));
  return {
    variants,
    variant,
    soldByVariant,
    needsVariant: soldByVariant && variant === null,
    soldOut,
    pickerMounted,
    select: (variantId) => select(productId, variantId),
  };
}

/** The sections that show a product's options and register as its picker. */
const PICKER_SECTIONS = new Set(["pdp_variants", "pdp_buy_box", "piece_stage"]);

/** True when the page carries a picker section. Known on the server from the
 *  page's sections (`runtime.page_section_types`), before any picker has
 *  mounted, so a buying section leaves its own option list out of the first
 *  paint instead of drawing it until the picker loads. */
export function pickerOnPage(runtime: { page_section_types?: string[] }): boolean {
  return runtime.page_section_types?.some((t) => PICKER_SECTIONS.has(t)) ?? false;
}

/** Units left of one variant: its stock less what unpaid orders hold. */
export function variantStockLeft(variant: Pick<ProductVariant, "stock_quantity" | "reserved_quantity">): number {
  return (variant.stock_quantity ?? 0) - (variant.reserved_quantity ?? 0);
}

/** Units left for a variant, or for the product when it has none. */
export function stockLeftFor(product: Pick<Product, "stock_quantity" | "reserved_quantity">, variant: ProductVariant | null): number {
  if (variant) return variantStockLeft(variant);
  return (product.stock_quantity ?? 0) - (product.reserved_quantity ?? 0);
}

/** Spread on the element that holds a picker's options, so a buying section
 *  can bring the shopper to it. */
export function variantPickerAnchor(productId: string): { "data-variant-picker": string } {
  return { "data-variant-picker": productId };
}

/** The product's picker section element, or null when none is on the page. */
export function variantPickerElement(productId: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return (
    Array.from(document.querySelectorAll<HTMLElement>("[data-variant-picker]")).find(
      (el) => el.dataset.variantPicker === productId,
    ) ?? null
  );
}

/** Scroll to the product's picker section and focus its first available
 *  option, in the first row still without a pick when each option has its own
 *  row. Called by a buying section when the shopper tries to buy before
 *  choosing and the choice lives in another section. */
export function focusVariantPicker(productId: string): void {
  const anchor = variantPickerElement(productId);
  if (!anchor) return;
  const owed = Array.from(anchor.querySelectorAll("[role=group]")).find(
    (row) => !row.querySelector("[aria-pressed=true]"),
  );
  anchor.scrollIntoView?.({ block: "center" });
  (owed ?? anchor).querySelector<HTMLElement>("button:not(:disabled), select:not(:disabled)")?.focus();
}
