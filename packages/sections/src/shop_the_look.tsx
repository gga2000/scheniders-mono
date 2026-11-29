// =====================================================================
// Section — shop_the_look
// =====================================================================
// One full-look photo with up to four glowing dots on the pieces in it.
// Tapping a dot opens a small glass card with that piece's photo, name,
// price and a button to its page; under the photo, how many pieces the
// look has and what they come to together. The merchant places each dot
// by its position on the photo (percent across, percent down) and picks
// the product it points at.
//
// Real only: the photo is the merchant's, a dot whose product is not on
// sale is dropped, and with no photo or no dot left the section renders
// nothing. The total is the plain sum of the pieces' prices.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Product } from "./types";
import { formatPrice } from "./helpers/format";
import { cardName } from "./helpers/product-name";
import type { LookSpot } from "./shop_the_look.client";
import { ShopTheLookClient } from "./shop_the_look.lazy";
import { RoomHero } from "./shop_the_look.hero.lazy";

const schema = z.object({
  /** "card" (default): the look as a framed photo with its heading and
   *  total. "hero": the opening of a page, one full-width room photo with
   *  a slow zoom, a headline (`title_i18n`) and the dots (Showroom). */
  layout: z.enum(["card", "hero"]).optional().catch(undefined),
  /** hero only: the headline over the room, up to two short lines. */
  title_i18n: i18nStringOptional.catch(undefined),
  heading_i18n: i18nStringOptional,
  hint_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  hotspots: z
    .array(
      z.object({
        product_id: z.string(),
        /** Percent across the photo, from the left edge. */
        x: z.number().min(0).max(100),
        /** Percent down the photo, from the top. */
        y: z.number().min(0).max(100),
      }),
    )
    .max(4),
  show_total: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "الإطلالة كاملة", en: "The whole look", ku: "هەموو ستایلەکە" },
  hint_i18n: { ar: "اضغط على النقاط", en: "Tap the dots", ku: "دەست لە خاڵەکان بدە" },
  image_url: "",
  hotspots: [],
  show_total: true,
};

export function resolveLook(props: Props, ctx: SectionRenderContext): { spots: LookSpot[]; total: number } {
  if (!props.image_url.trim()) return { spots: [], total: 0 };
  const pool: Product[] = [...ctx.products, ...(ctx.product ? [ctx.product] : [])];
  const byId = new Map(pool.map((p) => [p.id, p]));
  const spots: LookSpot[] = [];
  let total = 0;
  for (const h of props.hotspots) {
    const p = byId.get(h.product_id);
    if (!p || p.is_archived) continue;
    total += p.price;
    spots.push({
      id: p.id,
      x: h.x,
      y: h.y,
      name: cardName(p),
      price: formatPrice(p.price, ctx.runtime.locale),
      image: p.image_url ?? null,
      href: `/products/${encodeURIComponent(p.slug ?? p.id)}`,
    });
  }
  return { spots, total };
}

function ShopTheLookRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { spots, total } = resolveLook(props, ctx);
  const locale = ctx.runtime.locale;
  if (props.layout === "hero") {
    // The opening of the page: drawn from the headline even before the
    // merchant adds a room photo; the dots come with the photo.
    const title = resolveI18n(props.title_i18n, locale);
    const image = props.image_url.trim();
    if (!title && !image) return null;
    return (
      <RoomHero
        image={image || null}
        title={title}
        hint={spots.length > 0 ? resolveI18n(props.hint_i18n, locale) : ""}
        spots={spots}
        locale={locale}
      />
    );
  }
  if (spots.length === 0) return null;
  return (
    <ShopTheLookClient
      image={props.image_url}
      spots={spots}
      heading={resolveI18n(props.heading_i18n, locale)}
      hint={resolveI18n(props.hint_i18n, locale)}
      total={props.show_total && spots.length > 1 ? formatPrice(total, locale) : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "shop_the_look",
  category: "products",
  name: { en: "Shop the look", ar: "تسوّق الإطلالة" },
  description: {
    en: "One full-look photo with dots on each piece; tap a dot to see the piece and open it.",
    ar: "صورة إطلالة كاملة بيها نقاط على كل قطعة؛ دوس على النقطة تشوف القطعة وتفتحها.",
  },
  thumbnail: "/sections/shop_the_look.svg",
  valid_on: ["home", "product", "category"],
  schema,
  defaultProps,
  render: ShopTheLookRender,
};

registerSection(definition);
export default definition;
