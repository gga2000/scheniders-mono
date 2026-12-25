// =====================================================================
// Section — bouquet_stage
// =====================================================================
// One bouquet, screen-high, over a ground of its own colour. The occasions
// are written on a satin ribbon under it: choosing one changes the flowers,
// the big word behind them, the colour of the shop's top and the gifts
// listed below (the merchant's own products marked with that occasion).
// The photos are cut-outs on a transparent ground.
// =====================================================================

import { z } from "zod";
import { GIFT_OCCASION_IDS, GIFT_OCCASION_LABELS, resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { giftProducts } from "../../../helpers/gift-items";
import { toTile } from "../shell/product-tile";
import { BouquetStageClient } from "./bouquet-stage.lazy";
import type { Bouquet } from "./bouquet-stage.client";

const GIFTS_SHOWN = 4;

const bouquetSchema = z.object({
  occasion: z.enum(GIFT_OCCASION_IDS),
  /** The word behind the flowers; empty = the occasion's own name. */
  word_i18n: i18nStringOptional,
  line_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  /** The ground: the shop's background, its accent or its dark colour. */
  tone: z.enum(["light", "accent", "dark"]),
});

const schema = z.object({
  bouquets: z.array(bouquetSchema).min(1).max(6),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const IMG = "/example-products/looks/t4_warda";

const defaultProps: Props = {
  bouquets: [
    {
      occasion: "birthday",
      word_i18n: { ar: "ميلاد", en: "Birthday", ku: "لەدایکبوون" },
      line_i18n: { ar: "وردة تسبق الكيكة.", en: "Flowers before the cake.", ku: "گوڵ پێش کێک." },
      image_url: `${IMG}/bouquet-butter.webp`,
      tone: "light",
    },
    {
      occasion: "love",
      word_i18n: { ar: "محبة", en: "Love", ku: "خۆشەویستی" },
      line_i18n: { ar: "بدون مناسبة أحلى.", en: "Better for no reason at all.", ku: "بێ بۆنە خۆشترە." },
      image_url: `${IMG}/bouquet-lilac.webp`,
      tone: "accent",
    },
    {
      occasion: "grad",
      word_i18n: { ar: "مبروك", en: "Bravo", ku: "پیرۆزە" },
      line_i18n: { ar: "تعب سنين يستاهل باقة.", en: "Years of work deserve a bouquet.", ku: "ماندووبوونی ساڵان شایەنی چەپکێکە." },
      image_url: `${IMG}/bouquet-green.webp`,
      tone: "dark",
    },
  ],
  cta_label_i18n: { ar: "كل الهدايا", en: "All gifts", ku: "هەموو دیارییەکان" },
  cta_href: "/products",
};

function BouquetStageRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const gifts = giftProducts(ctx.products).filter((p) => p.is_visible !== false);
  const seen = new Set<string>();
  const bouquets = props.bouquets.flatMap((b, i): Bouquet[] => {
    if (seen.has(b.occasion)) return [];
    seen.add(b.occasion);
    const label = resolveI18n(GIFT_OCCASION_LABELS[b.occasion], locale);
    return [
      {
        occasion: b.occasion,
        label,
        word: resolveI18n(b.word_i18n, locale) || label,
        line: resolveI18n(b.line_i18n, locale),
        field: `bouquets[${i}]`,
        image: b.image_url,
        mood: b.tone,
        gifts: gifts.filter((p) => p.occasions?.includes(b.occasion)).slice(0, GIFTS_SHOWN).map(toTile),
      },
    ];
  });
  const cta = resolveI18n(props.cta_label_i18n, locale);
  return <BouquetStageClient bouquets={bouquets} cta={cta ? { label: cta, href: props.cta_href || "/products" } : null} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "bouquet_stage",
  category: "hero",
  name: { en: "Bouquet per occasion", ar: "باقة لكل مناسبة" },
  description: {
    en: "A screen-high bouquet; choosing an occasion on the ribbon changes the flowers, the colour and the gifts under them.",
    ar: "باقة بطول الشاشة، ومن يختار الزبون المناسبة من الشريط يتبدل الورد واللون والهدايا جوّاها.",
  },
  thumbnail: "/sections/bouquet_stage.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: BouquetStageRender,
};

registerSection(definition);
export default definition;
