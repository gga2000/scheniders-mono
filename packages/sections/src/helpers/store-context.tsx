"use client";

import { createContext, useContext } from "react";
import { createPortal } from "react-dom";
import Link, { useLinkStatus } from "next/link";

/**
 * Provides the URL prefix for store-internal links.
 *
 * - Subdomain mode (proxy rewrite):  base = ""        → links are "/cart"
 * - Path-based mode (direct access): base = "/s/acme" → links are "/s/acme/cart"
 */
const StoreBaseContext = createContext("");

export function StoreBaseProvider({
  base,
  children,
}: {
  base: string;
  children: React.ReactNode;
}) {
  return (
    <StoreBaseContext.Provider value={base}>
      {children}
    </StoreBaseContext.Provider>
  );
}

/** Returns the store base path ("" for subdomain, "/s/slug" for path-based). */
export function useStoreBase() {
  return useContext(StoreBaseContext);
}

/**
 * Drop-in replacement for next/link that prepends the store base path, and
 * shows the tap feedback while the page it opens is on its way.
 */
export function StoreLink({
  href,
  children,
  ...props
}: React.ComponentProps<typeof Link>) {
  const base = useStoreBase();
  const resolvedHref =
    typeof href === "string" && href.startsWith("/")
      ? `${base}${href}`
      : href;
  return (
    <Link href={resolvedHref} {...props}>
      {children}
      <StoreLinkPending />
    </Link>
  );
}

/**
 * A thin bar in the kit's primary colour along the top of the screen, from
 * the tap until the next page is on screen. Pages such as the product page
 * have no route skeleton (it held a visitor's whole first view back until the
 * last byte of the page had arrived), so this is what tells a shopper on a
 * weak signal that the tap landed. `useLinkStatus` is Next's own state for
 * this link's navigation: it clears when the page arrives or another
 * navigation replaces it, so nothing here can get stuck on.
 *
 * Rendered into the tenant container (the element carrying the brand-kit
 * tokens and the motion setting), where the fixed bar sits above the page.
 * The bar itself waits a beat before it shows (globals.css `.bk-nav-pending`),
 * so an instant move never flashes it.
 */
function StoreLinkPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  const host = document.querySelector("[data-bk-motion]") ?? document.body;
  return createPortal(<span aria-hidden="true" className="bk-nav-pending" />, host);
}
