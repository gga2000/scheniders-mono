// =====================================================================
// Client half of `free_gift_strip`: the strip itself, over the live cart. The
// schema, defaults and registry entry live in `./free_gift_strip.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import { useState } from "react";
import { freeGiftProgress, resolveI18n } from "@scheniders/shared";
import type { ClientSectionContext } from "./_types";
import { cs } from "./cart_checkout.strings";
import type { Props } from "./free_gift_strip";
import { GiftBar } from "./gift-box/gift-bar";
import { GiftBox } from "./gift-box/gift-box";
import { GiftWords } from "./gift-box/gift-words";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { Section } from "./helpers/primitives";
import { readingTextClass, readsRtl } from "./helpers/reading";
import { SOFT_RECEIPT } from "./helpers/soft-commerce";
import { cn } from "./helpers/utils";
import { useVoice } from "./helpers/voice";

/** The product the checkout adds. */
interface Gift {
  id: string;
  name: string;
  image: string | null;
}

export function FreeGiftStrip({ props, gift, ctx }: { props: Props; gift: Gift; ctx: ClientSectionContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const voice = useVoice();
  const subtotal = useCart((s) => s.getTotal());
  // The checkout gives no second one of what the shopper already pays for.
  const pays = useCart((s) => s.items.some((item) => item.product_id === gift.id));
  const loaded = useCartHydrated();
  const progress = freeGiftProgress(ctx.tenant.store_config_v2?.commerce?.free_gift, subtotal);

  // A cart remembered from before simply stands there; what the shopper adds
  // or takes out now moves the bar and the box.
  const [seen, setSeen] = useState({ loaded, subtotal });
  const [moves, setMoves] = useState(false);
  if (seen.loaded !== loaded || seen.subtotal !== subtotal) {
    setSeen({ loaded, subtotal });
    setMoves(seen.loaded && loaded);
  }

  if (!progress || pays) return null;
  const { remainingIqd, unlocked, percent } = progress;
  const words = resolveI18n(unlocked ? props.unlocked_label_i18n : props.heading_i18n, locale);

  return (
    <Section density="dense">
      <div className={cn(SOFT_RECEIPT, "flex items-center gap-3 py-2 pe-4 ps-2")}>
        <GiftBox
          open={unlocked}
          moves={moves}
          image={props.gift_image_url || gift.image}
          anyHost={Boolean(props.gift_image_url)}
        />
        <div className={cn("flex min-w-0 flex-1 flex-col gap-2", readingTextClass(locale))}>
          <div role="status">
            <GiftWords key={unlocked ? "here" : "left"} text={words} remaining={remainingIqd} gift={gift.name} says={moves && unlocked} locale={locale} />
          </div>
          <GiftBar percent={percent} moves={moves} rtl={rtl} />
          <p
            key={unlocked ? "adds" : "name"}
            className={cn("truncate text-sm leading-normal text-bk-ink-soft", moves && unlocked && "bk-gift-said")}
          >
            {unlocked ? voice(cs("giftComesWith", locale)) : <bdi>{gift.name}</bdi>}
          </p>
        </div>
      </div>
    </Section>
  );
}
