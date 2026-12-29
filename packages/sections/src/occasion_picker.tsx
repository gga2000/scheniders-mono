// =====================================================================
// Section — occasion_picker
// =====================================================================
// «شنو المناسبة؟»: round photo tiles for the merchant's occasions over a
// row of gifts (a grid on a wide screen). Tapping a tile narrows the row to
// every gift tagged with that occasion (the product editor's «تناسب هاي
// المناسبات») and says how many fit; tapping it again shows the first
// `limit` gifts, with a way on to all of them when there are more.
// «أهديها» on a gift opens the gift flow when one is on the page, and
// otherwise goes to the gift's page.
//
// Honest by construction: a tile shows only when at least one gift is
// tagged with it, and its photo is the merchant's own or, until they add
// one, the photo of the first gift that fits. With no tagged gift at all,
// the row of gifts shows alone.
// =====================================================================

import { z } from "zod";
import { GIFT_OCCASION_IDS, GIFT_OCCASION_LABELS, resolveI18n } from "@scheniders/shared";
import type { Product } from "./types";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { giftProducts, toGiftItem } from "./helpers/gift-items";
import type { OccasionTile } from "./occasion_picker.client";
import { OccasionPickerClient } from "./occasion_picker.lazy";

const occasionSchema = z.object({
  occasion: z.enum(GIFT_OCCASION_IDS),
  /** The merchant's own name for it; empty = the usual name. */
  label_i18n: i18nStringOptional,
  image_url: z.string().describe("image").optional(),
  hidden: z.boolean().optional(),
});

const schema = z.object({
  heading_i18n: i18nStringOptional,
  occasions: z.array(occasionSchema).max(9),
  /** How many gifts the row holds before a tile is tapped. */
  limit: z.number().int().min(2).max(24),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو المناسبة؟", en: "What's the occasion?", ku: "بۆنەکە چییە؟" },
  occasions: [{ occasion: "birthday" }, { occasion: "baby" }, { occasion: "grad" }, { occasion: "love" }],
  limit: 12,
};

/** How many gifts the section carries: every occasion's, with room to spare. */
const MAX_RAIL_ITEMS = 48;

/** The gifts the row and the tiles are drawn from: the same list, so a
 *  tile never offers an occasion whose gifts the row does not hold. */
function railGifts(products: Product[]): Product[] {
  return giftProducts(products).slice(0, MAX_RAIL_ITEMS);
}

/** The tiles worth showing, in the merchant's order: each with a gift. */
export function resolveOccasionTiles(props: Props, ctx: SectionRenderContext): OccasionTile[] {
  const locale = ctx.runtime.locale;
  const gifts = railGifts(ctx.products);
  const tiles: OccasionTile[] = [];
  const seen = new Set<string>();
  for (const o of props.occasions) {
    if (o.hidden || seen.has(o.occasion)) continue;
    seen.add(o.occasion);
    const fits = gifts.filter((p) => p.occasions?.includes(o.occasion));
    if (fits.length === 0) continue;
    const label = resolveI18n(o.label_i18n, locale).trim() || GIFT_OCCASION_LABELS[o.occasion][locale];
    const image = o.image_url?.trim() || fits.find((p) => p.image_url)?.image_url || null;
    tiles.push({ id: o.occasion, label, image });
  }
  return tiles;
}

function OccasionPickerRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const items = railGifts(ctx.products).map((p) => toGiftItem(p, locale));
  if (items.length === 0) return null;
  return (
    <OccasionPickerClient
      heading={resolveI18n(props.heading_i18n, locale)}
      tiles={resolveOccasionTiles(props, ctx)}
      items={items}
      limit={props.limit}
      more={giftProducts(ctx.products).length > props.limit}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "occasion_picker",
  anchor: "occasion",
  category: "products",
  name: { en: "Occasion picker", ar: "اختيار المناسبة" },
  description: {
    en: "Round photo tiles for your occasions over a row of gifts. A tap shows only the gifts for that occasion.",
    ar: "دوائر بصور مناسباتك فوق صف الهدايا. الضغطة تطلّع بس الهدايا اللي تناسب المناسبة.",
  },
  thumbnail: "/sections/occasion_picker.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: OccasionPickerRender,
};

registerSection(definition);
export default definition;
