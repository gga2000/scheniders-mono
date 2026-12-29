// =====================================================================
// Section — length_guide
// =====================================================================
// «وين توگفين؟». Abayas are sold by length, 52 to 60, and the number says
// little to a woman who has not measured one. Here a row of women stands
// against the wall, the shortest to the tallest, all in the same abaya. She
// slides a brass bar along the row until it rests on the head of the one as
// tall as herself, and reads her length; one tap shows the shop's own pieces
// that are in stock in it. The length is remembered on her phone.
//
// Which height wears which length is the merchant's own table. On a product's
// page the section speaks of that product, and stays away when none of its
// sizes is in the table.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { finished } from "../../t7/finished";
import { toPiece } from "../piece";
import type { Fitting } from "./length_guide.client";
import { LengthGuideClient } from "./length_guide.lazy";
import { lengthsIn, lengthsOf, type Length } from "./lengths";
import { RailStyle } from "./skin";

/** Pieces shown for one length. */
const MOST = 12;

const height = z.number().min(0).max(230).optional();
const schema = z.object({
  heading_i18n: i18nStringOptional,
  body_i18n: i18nStringOptional,
  /** Each length, how tall she is who wears it, and how long the abaya is. */
  lengths: z.array(z.object({ size: z.string().trim(), height_from: height, height_to: height, length_cm: z.number().min(0).max(250) })).max(7),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "وين توگفين؟", en: "Where do you stand?", ku: "لە کوێ دەوەستیت؟" },
  lengths: [
    { size: "52", height_from: 150, height_to: 157, length_cm: 132 },
    { size: "54", height_from: 157, height_to: 163, length_cm: 137 },
    { size: "56", height_from: 163, height_to: 168, length_cm: 142 },
    { size: "58", height_from: 168, height_to: 173, length_cm: 147 },
    { size: "60", height_from: 173, height_to: 178, length_cm: 152 },
  ],
};

/** What can be bought in each length, no more than `MOST` for one. */
function piecesFor(lengths: readonly Length[], ctx: SectionRenderContext): Fitting[] {
  const shown = lengths.map(() => 0);
  return ctx.products.flatMap((p) => {
    const piece = p.id === ctx.product?.id ? null : toPiece(p);
    if (!piece) return [];
    const at = lengthsIn(p, lengths).flatMap((l) => (l.available && shown[l.at] < MOST ? [l.at] : []));
    if (at.length === 0) return [];
    for (const i of at) shown[i] += 1;
    return [{ id: piece.id, href: piece.href, name: piece.name, price: piece.price, image: piece.image, at }];
  });
}

function LengthGuide({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const lengths = lengthsOf(finished(props.lengths, (l) => l.size !== "", defaultProps.lengths));
  const own = ctx.product ? lengthsIn(ctx.product, lengths) : null;
  if (own?.length === 0) return null;
  const locale = ctx.runtime.locale;
  return (
    <>
      <RailStyle />
      <LengthGuideClient
        title={resolveI18n(props.heading_i18n, locale).trim()}
        body={resolveI18n(props.body_i18n, locale).trim()}
        lengths={lengths}
        pieces={piecesFor(lengths, ctx)}
        own={own && ctx.product ? { id: ctx.product.id, there: own.filter((l) => l.available).map((l) => l.at) } : null}
        tenantId={ctx.tenant.id}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "length_guide",
  category: "products",
  name: { en: "Her length, by her height", ar: "القياس حسب الطول" },
  description: {
    en: "A row of women from the shortest to the tallest: the shopper stands beside the one as tall as she is, reads her abaya length and sees your pieces in it. You set which height wears which length.",
    ar: "صف نسوان من الأقصر للأطول: الزبونة توگف يم اللي بطولها، وتعرف قياس عبايتها وتشوف قطعك الموجودة بيه. إنت تحدد كل قياس لأي طول.",
  },
  thumbnail: "/sections/length_guide.svg",
  valid_on: ["home", "category", "product", "about", "faq"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: LengthGuide,
};

registerSection(definition);
export default definition;
