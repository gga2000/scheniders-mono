// =====================================================================
// Section — hero_stories
// =====================================================================
// The Boutique opening: two to five tall photos that play like phone
// stories. Bars across the top fill as each one plays; it moves on by
// itself every few seconds, a tap on either half goes back or forward,
// and pressing and holding pauses it. The photo zooms slowly and the
// headline's words rise in one by one, with one button under them.
//
// Slides are the merchant's own photos and words. Until they add some,
// the first in-stock products with a photo stand in (their own photo,
// name and price, linking to the product), so nothing here is a stock
// model presented as the store's own. It stops when off screen or when
// the tab is hidden, and with reduced motion it is a plain swipe rail.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { formatPrice } from "./helpers/format";
import { cardName } from "./helpers/product-name";
import { unitsLeft } from "./helpers/stock";
import { boutiqueString } from "./helpers/boutique-strings";
import type { Story } from "./hero_stories.client";
import { HeroStoriesClient } from "./hero_stories.lazy";

const schema = z.object({
  slides: z
    .array(
      z.object({
        image_url: z.string().describe("image"),
        /** Small line above the headline («خريف 2026»). */
        kicker_i18n: i18nStringOptional,
        headline_i18n: i18nStringOptional,
        cta_label_i18n: i18nStringOptional,
        /** Where the button goes: a product, a category or any page. */
        href: z.string().optional(),
      }),
    )
    .max(5),
  /** Seconds each story plays. */
  interval_seconds: z.number().int().min(3).max(10),
  /** With no slides yet, open on the first products with a photo. */
  products_fallback: z.boolean(),
  cta_label_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  slides: [],
  interval_seconds: 5,
  products_fallback: true,
  cta_label_i18n: { ar: "شوف التشكيلة", en: "See the collection", ku: "کۆکراوەکە ببینە" },
};

export function resolveStories(props: Props, ctx: SectionRenderContext): Story[] {
  const locale = ctx.runtime.locale;
  const fallbackCta = resolveI18n(props.cta_label_i18n, locale);
  const own = props.slides
    .filter((s) => s.image_url.trim().length > 0)
    .map((s, i) => ({
      id: `s${i}`,
      image: s.image_url,
      kicker: resolveI18n(s.kicker_i18n, locale).trim(),
      headline: resolveI18n(s.headline_i18n, locale).trim(),
      cta: resolveI18n(s.cta_label_i18n, locale).trim() || fallbackCta,
      href: s.href?.trim() || "/products",
    }));
  if (own.length > 0 || !props.products_fallback) return own;
  return ctx.products
    .filter((p) => p.image_url && unitsLeft(p) > 0)
    .slice(0, 3)
    .map((p) => ({
      id: p.id,
      image: p.image_url ?? "",
      kicker: formatPrice(p.price, locale),
      headline: cardName(p),
      // The story is one piece, so the button says so.
      cta: boutiqueString("see_piece", locale),
      href: `/products/${encodeURIComponent(p.slug ?? p.id)}`,
    }));
}

function HeroStoriesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const stories = resolveStories(props, ctx);
  if (stories.length === 0) return null;
  return <HeroStoriesClient stories={stories} seconds={props.interval_seconds} locale={ctx.runtime.locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "hero_stories",
  category: "hero",
  name: { en: "Stories hero", ar: "افتتاحية ستوريات" },
  description: {
    en: "Tall photos that play like phone stories: tap to move, hold to pause, one button.",
    ar: "صور طويلة تشتغل مثل الستوري: دوس للتنقل، اضغط وثبّت للإيقاف، وزر واحد.",
  },
  thumbnail: "/sections/hero_stories.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: HeroStoriesRender,
};

registerSection(definition);
export default definition;
