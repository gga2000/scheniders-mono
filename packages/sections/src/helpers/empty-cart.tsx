"use client";

import { createContext, use, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { cs } from "../cart_checkout.strings";
import { useCartHydrated } from "./cart-store";
import { Poster } from "./fit";
import { ChunkyLink, MaterialIcon } from "./primitives";
import { readsRtl } from "./reading";
import { SOFT_CARD, SOFT_PRIMARY, SoftPrimaryBody, dressAs } from "./soft-commerce";
import { useStoreBase } from "./store-context";
import { cn } from "./utils";
import { useVoice } from "./voice";

const UnderEmptyCart = createContext<ReactNode>(null);

/** Puts `offer` under the words of an empty cart, wherever the page around it says them. */
export function EmptyCartOffer({ offer, children }: { offer: ReactNode; children: ReactNode }) {
  return <UnderEmptyCart value={offer}>{children}</UnderEmptyCart>;
}

/**
 * An empty cart (or a checkout reached with nothing in it): the message and
 * one way forward, to the catalogue. A dead end with only "the cart is
 * empty" leaves the shopper to find the menu themselves.
 */
export function EmptyCartState({
  message,
  locale,
  soft,
  dressed,
  pieces,
}: {
  message: string;
  locale: LocaleCode;
  /** The soft (rounded card) style; otherwise the inked classic card. */
  soft?: boolean;
  /** A look lays the page out (looks/order-pages): the message is a poster
   *  and the way forward the page's one large button. */
  dressed?: boolean;
  /** A few of the shop's pieces, in the look's own cards. */
  pieces?: ReactNode;
}) {
  const base = useStoreBase();
  const offer = use(UnderEmptyCart);
  // Until the saved cart is read, "empty" is only what the page starts with.
  const cartLoaded = useCartHydrated();
  const browse = useVoice()(cs("browseProducts", locale));
  return (
    <section className="px-4 py-bk-section" data-cart-empty="" data-cart-style={soft ? "soft" : undefined} {...(dressed && dressAs("empty", locale))}>
      <div
        className={cn(
          "mx-auto flex max-w-2xl flex-col items-center gap-bk-sm p-bk-xl text-center",
          soft && SOFT_CARD,
        )}
        style={
          soft
            ? undefined
            : {
                backgroundColor: "var(--bk-surface-alt, #f7f4ee)",
                border: "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)",
                borderRadius: "var(--bk-radius-card, 1rem)",
              }
        }
      >
        <MaterialIcon name="shopping_bag" className="text-5xl text-bk-ink-faint" />
        <h1
          // Joined, not cn(): tailwind-merge reads text-bk-ink and the
          // text-bk-* size token as one group and would drop the colour.
          className={`${soft ? "font-bk-display text-bk-chapter" : "font-display text-bk-h2"} font-black text-bk-ink text-balance`}
        >
          {dressed ? <Poster text={message.replace(/\.$/, "")} perLine={8} /> : message}
        </h1>
        {pieces}
        {dressed ? (
          <a href={`${base}/products`} className={SOFT_PRIMARY}>
            <SoftPrimaryBody label={browse} rtl={readsRtl(locale)} />
          </a>
        ) : soft ? (
          <a
            href={`${base}/products`}
            className="inline-flex min-h-12 items-center justify-center rounded-bk-input border-bk border-bk-divider bg-bk-surface px-6 font-bk-body text-[15px] font-bold text-bk-ink transition-colors duration-bk-fast hover:bg-bk-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none"
          >
            {browse}
          </a>
        ) : (
          <ChunkyLink href={`${base}/products`} bg="cream" size="md">
            {browse}
          </ChunkyLink>
        )}
      </div>
      {cartLoaded ? offer : null}
    </section>
  );
}
