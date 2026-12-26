"use client";

import { useRef } from "react";
import type { ClientSectionContext } from "./_types";
import type { Props } from "./cart_bar";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { formatPrice } from "./helpers/format";
import { MaterialIcon } from "./helpers/primitives";
import { readsRtl } from "./helpers/reading";
import { useReserveBottom } from "./helpers/reserve-bottom";
import { itemsLabel, souqString } from "./helpers/souq-strings";
import { StoreLink } from "./helpers/store-context";
import { cn, PRESSABLE, SCREEN_BAR_LAYER } from "./helpers/utils";

export function CartBarRender({ props, ctx }: { props: Props; ctx: ClientSectionContext }) {
  const locale = ctx.runtime.locale;
  // The document is LTR in every locale, so the row flips by class: in
  // Arabic the count and words start on the right and the arrow points left.
  const rtl = readsRtl(locale);
  const hydrated = useCartHydrated();
  const count = useCart((s) => s.getItemCount());
  const total = useCart((s) => s.getTotal());
  const shown = hydrated && count > 0;
  const barRef = useRef<HTMLDivElement>(null);
  // While the bar shows, the footer's last line scrolls clear of it.
  useReserveBottom(barRef, shown);

  if (!shown) return null;

  return (
    <div
      ref={barRef}
      data-cart-bar
      data-bottom-bar=""
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-0 px-bk-md pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] motion-safe:animate-[bk-stage-enter_300ms_cubic-bezier(0.16,1,0.3,1)_both]",
        SCREEN_BAR_LAYER,
      )}
    >
      <StoreLink
        href="/cart"
        className={cn(
          "pointer-events-auto mx-auto flex min-h-14 max-w-3xl items-center gap-bk-sm px-bk-md shadow-lg",
          rtl && "flex-row-reverse",
          PRESSABLE,
        )}
        style={{
          backgroundColor: "var(--bk-primary, #1f5bff)",
          color: "var(--bk-on-primary, #ffffff)",
          borderRadius: "var(--bk-radius-card, 1.375rem)",
        }}
      >
        <span
          className="flex h-8 min-w-8 items-center justify-center rounded-full px-2 font-bk-body text-sm font-bold tabular-nums"
          style={{ backgroundColor: "rgb(255 255 255 / 0.2)" }}
          aria-label={itemsLabel(count, locale)}
        >
          {count}
        </span>
        <span className={cn("flex-1 font-bk-display text-base font-black", rtl ? "text-right" : "text-left")}>
          {souqString("view_cart", locale)}
        </span>
        {props.show_total && (
          <bdi className="font-bk-display text-base font-black tabular-nums">{formatPrice(total, locale)}</bdi>
        )}
        <MaterialIcon name={rtl ? "chevron_left" : "chevron_right"} className="text-2xl" />
      </StoreLink>
    </div>
  );
}
