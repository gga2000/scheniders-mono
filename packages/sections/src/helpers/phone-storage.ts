"use client";

// =====================================================================
// phone-storage — what a store keeps on the shopper's phone
// =====================================================================
// The cart and the shared basket this phone is in both live here, each shop's
// own apart from the others', and shared by the store's open tabs.
// =====================================================================

import { createJSONStorage } from "zustand/middleware";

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
 * Server-safe storage adapter. When a store that persists is imported during
 * SSR (which happens because some sections that use it are bundled into pages
 * that may render on the server before "use client" hydration), accessing
 * `localStorage` throws. This adapter no-ops on the server and, in the
 * browser, namespaces every key by tenant (EC22) before deferring to the real
 * `localStorage`. The key is re-derived from the CURRENT path on each call, so
 * navigating between tenants reads/writes the right bucket.
 */
export const phoneStorage = <S>() => createJSONStorage<S>(() => {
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
  // the store. It then goes on in this page's memory. It must never throw: an
  // order was saved and its page hung on emptying the cart.
  const unsaved = new Map<string, string | null>();
  const keep = (key: string, value: string | null): void => {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
      unsaved.delete(key);
    } catch (error: unknown) {
      if (!unsaved.has(key)) console.warn(`[phone-storage] the phone did not keep ${key}; it stays in this page`, error);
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
        console.warn(`[phone-storage] ${key} cannot be read`, error);
        return null;
      }
    },
    setItem: (k: string, v: string) => keep(cartKeyFor(k, window.location.pathname), v),
    removeItem: (k: string) => keep(cartKeyFor(k, window.location.pathname), null),
  };
});

/** Calls back when another tab of this store changed what is kept under `name`. Returns the stop. */
export function onOtherTabs(name: string, changed: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    // A null key: everything was cleared.
    if (event.key === null || event.key === cartKeyFor(name, window.location.pathname)) changed();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
