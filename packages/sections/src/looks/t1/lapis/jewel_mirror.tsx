// =====================================================================
// Section — jewel_mirror (the second scene of Lapis)
// =====================================================================
// How does it look worn? The shop's round gold mirror stands on the counter
// with a few pieces lying before it. The shopper takes one, the mirror swings
// over on its pins and shows it being worn, with its name, its price and the
// way to it beside the glass. A tap on the mirror itself brings the next one.
//
// What the mirror shows is a product's second photo, the one shops keep for
// the piece on a hand or a neck, else its only one. A shop with one piece
// sees all of that piece's photos in it. A piece without a photo has nothing
// to show and stays out.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { productPhotos, secondPhoto } from "../photos";
import { asPiece } from "../piece";
import type { Worn } from "./jewel_mirror.client";
import { JewelMirrorClient } from "./jewel_mirror.lazy";
import { mixed } from "./mixed";
import { LapisStyle } from "./skin";

/** As many as lie side by side on a phone, and as many photos of a single one. */
const MOST = 5;

const schema = z.object({
  title_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  /** The pieces on the counter, in this order; empty = the shop's own. */
  manual_product_ids: z.array(z.string()),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  title_i18n: { ar: "المراية ما تجامل", en: "Mirrors don’t lie", ku: "ئاوێنە درۆ ناکات" },
  cta_label_i18n: { ar: "شوف القطعة", en: "See the piece", ku: "پارچەکە ببینە" },
  manual_product_ids: [],
};

/** The first one goes last: most pages have just shown it. */
const turned = <T,>([first, ...rest]: T[]): T[] => (first === undefined ? [] : [...rest, first]);

function toTryOn(props: Props, ctx: SectionRenderContext): Worn[] {
  const picked = pickedProducts(props.manual_product_ids, ctx);
  const shown = (picked.length > 0 ? picked : mixed(ctx.products, ctx)).filter((p) => p.image_url && !p.is_archived && !p.box_slots);
  const here = shown.filter((p) => !asPiece(p).soldOut);
  const pool = here.length > 0 ? here : shown;
  const worn = [...pool.filter(secondPhoto), ...pool.filter((p) => !secondPhoto(p))].slice(0, MOST);
  const set = picked.length > 0 ? worn : turned(worn);
  return set.map((p) => {
    const { href, price } = asPiece(p);
    const photos = set.length === 1 ? turned(productPhotos(p)).slice(0, MOST) : [secondPhoto(p) ?? p.image_url ?? ""];
    return { id: p.id, name: cardName(p), href, price, image: p.image_url ?? "", photos };
  });
}

function JewelMirror({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const pieces = toTryOn(props, ctx);
  if (pieces.length === 0) return null;
  const locale = ctx.runtime.locale;
  return (
    <>
      <LapisStyle />
      <JewelMirrorClient
        pieces={pieces}
        title={resolveI18n(props.title_i18n, locale)}
        cta={resolveI18n(props.cta_label_i18n, locale) || resolveI18n(defaultProps.cta_label_i18n, locale)}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "jewel_mirror",
  category: "products",
  name: { en: "Swinging mirror", ar: "المراية الدوّارة" },
  description: {
    en: "A gold mirror that swings over to show each piece being worn (the product's second photo).",
    ar: "مراية ذهبية تنقلب وتراوي كل قطعة ملبوسة (الصورة الثانية للمنتج).",
  },
  thumbnail: "/sections/jewel_mirror.svg",
  valid_on: ["home", "about", "category"],
  schema,
  defaultProps,
  picks: picksFrom("manual_product_ids"),
  render: JewelMirror,
};

registerSection(definition);
export default definition;
