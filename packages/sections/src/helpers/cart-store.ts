"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { CartItem, DiscountCode } from "@scheniders/shared";
import { GIFT_WRAP_LINE_KEY, priceOrderLines } from "@scheniders/shared";
import { adoptUnitPrice } from "./adopt-price";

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
  /** The sorry credit the checkout form takes off (IQD), for the order summary. */
  credit: number;
  setCredit: (iqd: number) => void;
  /** Discount engine: applied coupon code, shared cart→checkout (validated +
   *  priced server-side; the client only previews it). */
  couponCode: string | null;
  /** The applied code's definition, as /api/coupon/validate returned it: the
   *  store's coupon list is never sent to the browser, so this is what the
   *  cart and checkout preview the saving from. */
  coupon: DiscountCode | null;
  setCoupon: (coupon: DiscountCode | null) => void;
  addItem: (item: CartItem) => void;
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

/** One cart line: product, variant and, for a box, its contents key. */
function sameLine(i: CartItem, productId: string, variantId: string | null, lineKey: string | undefined): boolean {
  return i.product_id === productId && i.variant_id === variantId && i.line_key === lineKey;
}

/**
 * Per-tenant cart key (EC22). The storefront is path-based — `/s/tenant-a` and
 * `/s/tenant-b` share one origin, so a single global `scheniders-cart` key let
 * tenant B's reload show tenant A's cart (cross-tenant COD line items). We
 * namespace the key by the `/s/<tenant>` segment so each store gets its own
 * bucket. Custom-domain stores have no `/s/<tenant>` segment and are already
 * isolated by hostname → they keep the base key. Pure + path-injected so it's
 * unit-testable without a DOM.
 */
export function cartKeyFor(baseName: string, pathname: string): string {
  // The editor preview runs on the store's own origin, so without its own
  // bucket a test add-to-cart in the editor would overwrite the merchant's
  // real cart on that browser.
  const preview = pathname.match(/^\/_preview\/([^/]+)/);
  if (preview) return `${baseName}:preview:${decodeURIComponent(preview[1])}`;
  const m = pathname.match(/^\/s\/([^/]+)/);
  return m ? `${baseName}:${decodeURIComponent(m[1])}` : baseName;
}

/**
 * Server-safe storage adapter. When `cart-store` is imported during SSR
 * (which happens because some sections that use it are bundled into pages
 * that may render on the server before "use client" hydration), accessing
 * `localStorage` throws. This adapter no-ops on the server and, in the
 * browser, namespaces every key by tenant (EC22) before deferring to the real
 * `localStorage`. The key is re-derived from the CURRENT path on each call, so
 * navigating between tenants reads/writes the right bucket.
 */
const serverSafeStorage = createJSONStorage<CartState>(() => {
  if (typeof window === "undefined") {
    // Stub matching the StateStorage interface — never called server-side
    // because `persist` only reads on hydrate (which is client-only).
    const memory: Record<string, string> = {};
    return {
      getItem: (k: string) => memory[k] ?? null,
      setItem: (k: string, v: string) => {
        memory[k] = v;
      },
      removeItem: (k: string) => {
        delete memory[k];
      },
    };
  }
  // What the phone would not keep, by key: its storage is full, or closed to
  // the store. The cart then goes on in this page's memory. It must never
  // throw: an order was saved and its page hung on emptying the cart.
  const unsaved = new Map<string, string | null>();
  const keep = (key: string, value: string | null): void => {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
      unsaved.delete(key);
    } catch (error: unknown) {
      if (!unsaved.has(key)) console.warn("[cart] the phone's storage took no change; the cart stays in this page", error);
      unsaved.set(key, value);
    }
  };
  return {
    getItem: (k: string) => {
      const key = cartKeyFor(k, window.location.pathname);
      const inMemory = unsaved.get(key);
      if (inMemory !== undefined) return inMemory;
      try {
        return window.localStorage.getItem(key);
      } catch (error: unknown) {
        console.warn("[cart] the phone's storage cannot be read", error);
        return null;
      }
    },
    setItem: (k: string, v: string) => keep(cartKeyFor(k, window.location.pathname), v),
    removeItem: (k: string) => keep(cartKeyFor(k, window.location.pathname), null),
  };
});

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
export function followOtherTabs(): () => void {
  const onStorage = (event: StorageEvent) => {
    // A null key: everything was cleared.
    if (event.key === null || event.key === cartKeyFor(CART_NAME, window.location.pathname)) loadSavedCart();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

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
        credit: 0,
        setCredit: (iqd) => set({ credit: iqd }),
        couponCode: null,
        coupon: null,
        setCoupon: (coupon) => set({ coupon, couponCode: coupon?.code ?? null }),
        addItem: (item) => {
          addListeners.forEach((listener) => listener(item));
          set((state) => {
            const existing = state.items.find((i) =>
              sameLine(i, item.product_id, item.variant_id, item.line_key),
            );
            if (existing) {
              // Adding more of something already in the cart can cross a
              // quantity break, so the line is repriced at its new total rather
              // than keeping the price the first unit was added at.
              return {
                items: state.items.map((i) =>
                  i === existing ? repriced(i, i.quantity + item.quantity) : i,
                ),
              };
            }
            return {
              items: [...state.items, item.quantity > MAX_LINE_QUANTITY ? repriced(item, item.quantity) : item],
            };
          });
        },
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
      storage: serverSafeStorage,
      // The credit is what the form was told a moment ago, never a saved fact.
      partialize: (state) => ({ ...state, credit: 0 }),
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
