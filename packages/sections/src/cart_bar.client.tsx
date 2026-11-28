"use client";

import type { SectionRenderContext } from "./_types";
import type { Props } from "./cart_bar";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { formatPrice } from "./helpers/format";
import { MaterialIcon } from "./helpers/primitives";
import { souqString } from "./helpers/souq-strings";
import { StoreLink } from "./helpers/store-context";
import { cn, PRESSABLE } from "./helpers/utils";

export function CartBarRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const hydrated = useCartHydrated();
  const count = useCart((s) => s.getItemCount());
  const total = useCart((s) => s.getTotal());
  if (!hydrated || count === 0) return null;

  return (
    <div
      data-cart-bar
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-bk-md pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] motion-safe:animate-[bk-stage-enter_300ms_cubic-bezier(0.16,1,0.3,1)_both]"
    >
      <StoreLink
        href="/cart"
        className={cn(
          "pointer-events-auto mx-auto flex min-h-14 max-w-3xl items-center gap-bk-sm px-bk-md shadow-lg",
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
          aria-label={souqString("items", locale, { count })}
        >
          {count}
        </span>
        <span className="flex-1 font-bk-display text-base font-black">{souqString("view_cart", locale)}</span>
        {props.show_total && (
          <bdi className="font-bk-display text-base font-black tabular-nums">{formatPrice(total, locale)}</bdi>
        )}
        <MaterialIcon name="chevron_left" className="text-2xl rtl:rotate-0 ltr:rotate-180" />
      </StoreLink>
    </div>
  );
}
