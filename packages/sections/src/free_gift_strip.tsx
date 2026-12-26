// =====================================================================
// Section — free_gift_strip
// =====================================================================
// The cart's free gift: how much is left to spend for it, and the box that
// opens once the cart is worth it. The gift and its amount come from
// `commerce.free_gift`, which is what the checkout reads when it adds the
// line. The section's own `threshold_iqd` prop is kept for schema back-compat
// but deliberately NOT used: two thresholds would let the strip promise a gift
// at one number while the server granted it at another.
//
// No strip without a gift the checkout would really add: none set, or one that
// is hidden or sold out. An unkept promise is worse than a missing strip.
// =====================================================================

import { z } from "zod";
import { resolveFreeGift, type StoreConfigV2 } from "@scheniders/shared";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { FreeGiftStrip } from "./free_gift_strip.lazy";
import { GIFT_COPY, withCurrentGiftCopy } from "./free_gift_strip.copy";
import { toClientContext } from "./helpers/client-context";
import { pickedProducts } from "./helpers/picked-products";
import { cardName } from "./helpers/product-name";
import { isBuyable } from "./helpers/stock";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  threshold_iqd: z.number().int().positive(),
  gift_image_url: z.string().describe("image").optional(),
  unlocked_label_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: GIFT_COPY.heading_i18n,
  threshold_iqd: 75_000,
  gift_image_url: undefined,
  unlocked_label_i18n: GIFT_COPY.unlocked_label_i18n,
};

/** The product the checkout adds; null while no gift is on. */
function giftId(commerce: StoreConfigV2["commerce"] | null | undefined): string | null {
  const { enabled, productId } = resolveFreeGift(commerce?.free_gift);
  return enabled ? productId : null;
}

function GiftSection({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const id = giftId(ctx.tenant.store_config_v2?.commerce);
  const [gift] = id ? pickedProducts([id], ctx) : [];
  if (!gift || !isBuyable(gift)) return null;
  return (
    <FreeGiftStrip
      props={props}
      gift={{ id: gift.id, name: cardName(gift), image: gift.image_url ?? null }}
      ctx={toClientContext(ctx)}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "free_gift_strip",
  category: "conversion",
  name: { en: "Free gift strip", ar: "شريط الهدية المجانية" },
  description: {
    en: "Cart progress bar toward a free-gift spending threshold.",
    ar: "شريط بالسلة يبيّن شكد باقي للزبون حتى ياخذ هدية مجانية.",
  },
  thumbnail: "/sections/free_gift_strip.svg",
  valid_on: ["cart", "checkout"],
  schema,
  defaultProps,
  render: GiftSection,
  withCurrentCopy: withCurrentGiftCopy,
  picks: (_props, commerce) => {
    const id = giftId(commerce);
    return id ? [id] : [];
  },
};

registerSection(definition);
export default definition;
