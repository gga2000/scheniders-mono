// =====================================================================
// Section — cover_spin
// =====================================================================
// A phone cover shop's opening: «لبّس موبايلك». One phone hangs in the
// room. A flick spins it, and each full turn it comes back wearing the next
// cover: the word on the wall, the light in the room and the whole page take
// the cover's colour. Five round samples do the same by a tap. The cover on
// the phone is a product of the shop: the merchant can pick it, else it is
// found by its name, and a cover nobody sells stays a picture with a way to
// all the products under it.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { slim } from "../../t3/shared";
import { finished } from "../../t7/finished";
import { findNamed, named } from "../find";
import type { Cover } from "./cover_spin.client";
import { CoverSpinClient } from "./cover_spin.lazy";
import { TONES } from "./tone-names";

const cover = z.object({
  /** The one word on the wall («منفوخ»). */
  big_word_i18n: i18nStringSchema,
  /** The back of the phone in this cover, cut out of its photo. */
  image_url: urlString,
  tone: z.enum(TONES),
  product_ids: z.array(z.string()).max(6),
});

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** The small word under the phone that says it turns. */
  spin_label_i18n: i18nStringOptional,
  covers: z.array(cover).min(2).max(5),
  button_label_i18n: i18nStringOptional,
  button_href: z.string().optional(),
  /** The page's colours follow the cover. */
  page_follows: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const back = (name: string) => ({ image_url: `/example-products/looks/t8_takka/cover-${name}.webp`, product_ids: [] });

const defaultProps: Props = {
  heading_i18n: { ar: "لبّس موبايلك", en: "Dress your phone", ku: "مۆبایلەکەت بپۆشە" },
  spin_label_i18n: { ar: "لفّه", en: "Spin it", ku: "بیسوڕێنە" },
  covers: [
    { ...back("puffy"), tone: "pink", big_word_i18n: { ar: "منفوخ", en: "Puffy", ku: "ئاوساو" } },
    { ...back("ribbed"), tone: "butter", big_word_i18n: { ar: "مضلّع", en: "Ribbed", ku: "ڕیزدار" } },
    { ...back("fur"), tone: "lilac", big_word_i18n: { ar: "فرو", en: "Fluffy", ku: "فەروو" } },
    { ...back("wavy"), tone: "mint", big_word_i18n: { ar: "مموّج", en: "Wavy", ku: "شەپۆلدار" } },
    { ...back("leather"), tone: "tomato", big_word_i18n: { ar: "جلد", en: "Leather", ku: "چەرم" } },
  ],
  button_label_i18n: { ar: "شوف الكفرات", en: "See the covers", ku: "کەڤەرەکان ببینە" },
  button_href: "/products",
  page_follows: true,
};

export function resolveCovers(props: Props, ctx: SectionRenderContext): Cover[] {
  const locale = ctx.runtime.locale;
  return finished(props.covers, (c) => c.image_url !== "", defaultProps.covers).map((c) => {
    const words = Object.values(c.big_word_i18n).filter((word) => typeof word === "string");
    const [sold] = findNamed(ctx, c.product_ids, named(...words));
    return {
      word: resolveI18n(c.big_word_i18n, locale),
      image: c.image_url,
      tone: c.tone,
      product: sold ? slim(sold) : null,
    };
  });
}

function CoverSpinRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <CoverSpinClient
      heading={resolveI18n(props.heading_i18n, locale)}
      spin={resolveI18n(props.spin_label_i18n, locale)}
      covers={resolveCovers(props, ctx)}
      button={props.button_href ? { label: resolveI18n(props.button_label_i18n, locale), href: props.button_href } : null}
      shop={ctx.tenant.business_name}
      tintPage={props.page_follows}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "cover_spin",
  category: "hero",
  name: { en: "Spin the phone", ar: "لفّ الموبايل" },
  description: {
    en: "One phone the shopper spins with a flick. Every turn it wears the next cover, and the whole page takes the cover's colour.",
    ar: "موبايل واحد الزبون يلفّه بإصبعه. كل لفة يلبس كفر جديد، والمتجر كله ياخذ لون الكفر.",
  },
  thumbnail: "/sections/cover_spin.svg",
  valid_on: ["home"],
  // It looks through the whole shop, not the home page's first few.
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("covers", "product_ids"),
  render: CoverSpinRender,
};

registerSection(definition);
export default definition;
