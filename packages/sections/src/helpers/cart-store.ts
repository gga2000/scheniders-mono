"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CartItem, DiscountCode } from "@scheniders/shared";
import { GIFT_WRAP_LINE_KEY, priceOrderLines } from "@scheniders/shared";
import { adoptUnitPrice } from "./adopt-price";
import { onOtherTabs, phoneStorage } from "./phone-storage";
import { plainName } from "./product-name";

/** The most units of one line the checkout accepts. The cart stops there, so
 *  a shopper never builds an order the server must refuse. */
export const MAX_LINE_QUANTITY = 100;

const CART_NAME = "scheniders-cart";

interface CartState {
  items: CartItem[];
  /** Shipping R2b: the governorate the checkout form selected, so the order
   *  summary (a separate section) can show the SAME per-governorate fee. */
  governorate: string | null;
  setGovernorate: (code: string | null) => void;
  /** Discount engine: applied coupon code, shared cart→checkout (validated +
   *  priced server-side; the client only previews it). */
  couponCode: string | null;
  /** The applied code's definition, as /api/coupon/validate returned it: the
   *  store's coupon list is never sent to the browser, so this is what the
   *  cart and checkout preview the saving from. */
  coupon: DiscountCode | null;
  setCoupon: (coupon: DiscountCode | null) => void;
  addItem: (item: CartItem) => void;
  /** Lines that were in this cart before come back to it: nobody adds them now, so nothing flies in. */
  bringBack: (items: readonly CartItem[]) => void;
  /** `lineKey` picks one box line; leave it out for every other line. */
  removeItem: (productId: string, variantId: string | null, lineKey?: string) => void;
  /** Drop every line of one product, whatever its variant. */
  removeProduct: (productId: string) => void;
  updateQuantity: (productId: string, variantId: string | null, qty: number, lineKey?: string) => void;
  /** Wrap or unwrap one line (`wrapPrice` null unwraps). A wrapped line
   *  joins an already wrapped line of the same product and variant. */
  setGiftWrap: (productId: string, variantId: string | null, lineKey: string | undefined, wrapPrice: number | null) => void;
  /** EC24: correct a line's unit price after the server reports a reprice. */
  updatePrice: (productId: string, variantId: string | null, price: number, lineKey?: string) => void;
  clearCart: () => void;
  getTotal: () => number;
  getItemCount: () => number;
}

/**
 * Re-apply the line's own quantity ladder for a new quantity, through the
 * same `priceOrderLines` the checkout server prices with. The cart
 * presents no order bumps, so it passes none: an add-on put in the cart on
 * its own is shown, and charged, its full price.
 *
 * Always computed from `base_price`, so calling it repeatedly is safe. A line
 * with no `base_price` — one persisted before that field existed — keeps the
 * price it has: there is nothing to recompute from, and guessing would be
 * worse than leaving a stale line for the server to correct.
 */
function repriced(item: CartItem, wanted: number): CartItem {
  const quantity = Math.min(wanted, MAX_LINE_QUANTITY);
  if (typeof item.base_price !== "number") return { ...item, quantity };
  return {
    ...item,
    quantity,
    price: wrapOf(item) + priceOrderLines(
      [
        {
          productId: item.product_id,
          basePrice: item.base_price,
          quantity,
          shownPrice: item.base_price,
          tiers: item.price_tiers,
        },
      ],
      null,
    )[0],
  };
}

/** The wrap price per unit already in a line's price. */
function wrapOf(item: CartItem): number {
  return item.gift_wrap === true ? Math.max(0, item.gift_wrap_price ?? 0) : 0;
}

/** The line at the unit price the server charges for it. What the line keeps
 *  to reprice itself (its base price and quantity breaks) is corrected too,
 *  or the next quantity change would bring the stale price back. */
function withServerPrice(item: CartItem, price: number): CartItem {
  if (typeof item.base_price !== "number") return { ...item, price };
  const { base, tiers } = adoptUnitPrice(
    { base: item.base_price, tiers: item.price_tiers },
    item.quantity,
    Math.max(0, price - wrapOf(item)),
  );
  return { ...item, price, base_price: base, ...(tiers ? { price_tiers: [...tiers] } : {}) };
}

/** The line as wrapped (`wrapPrice` a number) or unwrapped (null). */
export function withGiftWrap(item: CartItem, wrapPrice: number | null): CartItem {
  const unwrappedPrice = item.price - wrapOf(item);
  const { gift_wrap: _wrap, gift_wrap_price: _wrapPrice, line_key: _key, ...rest } = item;
  if (wrapPrice === null) return { ...rest, price: unwrappedPrice };
  return { ...rest, gift_wrap: true, gift_wrap_price: wrapPrice, line_key: GIFT_WRAP_LINE_KEY, price: unwrappedPrice + wrapPrice };
}

/** The lines with one more: more of a line the cart has already joins it. That
 *  can cross a quantity break, so the line is repriced at its new total rather
 *  than keeping the price the first unit was added at. */
function withLine(items: readonly CartItem[], item: CartItem): CartItem[] {
  const existing = items.find((i) => sameLine(i, item.product_id, item.variant_id, item.line_key));
  if (existing) return items.map((i) => (i === existing ? repriced(i, i.quantity + item.quantity) : i));
  return [...items, item.quantity > MAX_LINE_QUANTITY ? repriced(item, item.quantity) : item];
}

/** One cart line: product, variant and, for a box, its contents key. */
function sameLine(i: CartItem, productId: string, variantId: string | null, lineKey: string | undefined): boolean {
  return i.product_id === productId && i.variant_id === variantId && i.line_key === lineKey;
}

const addListeners = new Set<(item: CartItem) => void>();

/** Calls `listener` each time a shopper puts something in the cart, just before the cart changes. */
export function onCartAdd(listener: (item: CartItem) => void): () => void {
  addListeners.add(listener);
  return () => addListeners.delete(listener);
}

/**
 * Reads the saved cart in. Every change to the cart does this first: a button
 * can answer a tap before <CartHydrator> has run, and another tab may have
 * added something since. A change made to an old copy would be saved over it.
 */
export function loadSavedCart(): void {
  void useCart.persist.rehydrate();
}

/** Shows what another tab of this store does to the cart. Returns the stop. */
export const followOtherTabs = (): (() => void) => onOtherTabs(CART_NAME, loadSavedCart);

export const useCart = create<CartState>()(
  persist(
    (setLoaded, get) => {
      const set: typeof setLoaded = (change) => {
        loadSavedCart();
        setLoaded(change);
      };
      return {
        items: [],
        governorate: null,
        setGovernorate: (code) => set({ governorate: code }),
        couponCode: null,
        coupon: null,
        setCoupon: (coupon) => set({ coupon, couponCode: coupon?.code ?? null }),
        addItem: (shown) => {
          // A card hands over the name it shows; the cart keeps the merchant's.
          const item = { ...shown, name: plainName(shown.name) };
          addListeners.forEach((listener) => listener(item));
          set((state) => ({ items: withLine(state.items, item) }));
        },
        bringBack: (items) => set((state) => ({ items: items.reduce(withLine, state.items) })),
        removeItem: (productId, variantId, lineKey) =>
          set((state) => ({
            items: state.items.filter((i) => !sameLine(i, productId, variantId, lineKey)),
          })),
        removeProduct: (productId) =>
          set((state) => ({
            items: state.items.filter((i) => i.product_id !== productId),
          })),
        updateQuantity: (productId, variantId, qty, lineKey) =>
          set((state) => ({
            items: state.items
              .map((i) => (sameLine(i, productId, variantId, lineKey) ? repriced(i, Math.max(0, qty)) : i))
              .filter((i) => i.quantity > 0),
          })),
        setGiftWrap: (productId, variantId, lineKey, wrapPrice) =>
          set((state) => {
            const line = state.items.find((i) => sameLine(i, productId, variantId, lineKey));
            // A box line has its own key; wrapping is for plain lines only.
            if (!line || line.box_pieces) return state;
            const next = withGiftWrap(line, wrapPrice);
            const twin = state.items.find((i) => i !== line && sameLine(i, productId, variantId, next.line_key));
            if (twin) {
              return {
                items: state.items
                  .filter((i) => i !== line)
                  .map((i) => (i === twin ? repriced(i, i.quantity + line.quantity) : i)),
              };
            }
            return { items: state.items.map((i) => (i === line ? next : i)) };
          }),
        updatePrice: (productId, variantId, price, lineKey) =>
          set((state) => ({
            items: state.items.map((i) =>
              sameLine(i, productId, variantId, lineKey) ? withServerPrice(i, Math.max(0, Math.round(price))) : i,
            ),
          })),
        clearCart: () => set({ items: [] }),
        getTotal: () =>
          get().items.reduce((sum, item) => sum + item.price * item.quantity, 0),
        getItemCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),
      };
    },
    {
      name: CART_NAME,
      storage: phoneStorage<CartState>(),
      // Cart is per-storefront subdomain — browser already isolates by hostname.
      //
      // skipHydration: the store starts EMPTY on both the server and the first
      // client render, so cart-rendering sections (cart_summary, line items,
      // checkout, sticky bar…) match between SSR and hydration — no mismatch.
      // The persisted cart is loaded from localStorage after mount by the
      // <CartHydrator> mounted in the storefront layout, which calls
      // `loadSavedCart()`.
      skipHydration: true,
    },
  ),
);

/**
 * True once the persisted cart has loaded from storage. The cart starts
 * empty on every render until then (skipHydration), so "the cart is empty"
 * is only a fact after this turns true; before it, an empty-state would
 * flash for every shopper who does have items.
 */
export function useCartHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useCart.persist.onFinishHydration(onChange),
    () => useCart.persist.hasHydrated(),
    () => false,
  );
}
