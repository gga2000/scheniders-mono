// =====================================================================
// Section — buyer_words
// =====================================================================
// What buyers wrote, on the home page: the shop's most reviewed perfume,
// its rating, and its newest approved reviews as cards to swipe through,
// each naming the perfume it is about. Every card is a real review as the
// perfume's own page shows it: nothing is typed here. A shop with no
// approved review shows no such part.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { displayRating } from "../../helpers/format";
import { readsRtl } from "../../helpers/reading";
import { displayNameOf, reviewCountLabel } from "../../pdp_express/identity-label";
import { CARDS_CSS } from "./home.styles";
import { Stars } from "./icons";
import { QuoteCard } from "./quote-card";
import { quoteOf } from "./quotes";
import { COLUMN_CSS } from "./unit";
import { word } from "./words";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** How many reviews stand in the row. */
  count: z.number().int().min(2).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "آراء\nالزباين", en: "What buyers\nsay" },
  count: 5,
};

function BuyerWordsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const ar = rtl ? " rh-ar" : "";
  // The route put the reviews on the page's most reviewed product.
  const product = ctx.products.find((p) => (p.reviews?.length ?? 0) > 0);
  const quotes = (product?.reviews ?? []).flatMap((review) => {
    const quote = quoteOf(review);
    return quote ? [{ id: review.id, quote }] : [];
  });
  if (!product || quotes.length === 0) return null;
  const name = displayNameOf(product);
  const rating = product.avg_rating && product.review_count ? displayRating(product.avg_rating) : null;
  const about = `${word("reviewOf", locale)} ${name}`;

  return (
    <div className="rh" data-reads={rtl ? "rtl" : "ltr"}>
      <style href="bk-rh-column" precedence="bk-sections">
        {COLUMN_CSS}
      </style>
      <style href="bk-rh-cards" precedence="bk-sections">
        {CARDS_CSS}
      </style>
      <section className="rh-words">
        <div className={`rh-hd${ar}`}>
          <h2>{resolveI18n(props.heading_i18n, locale)}</h2>
          {rating !== null && (
            <div className="rh-rate">
              <b className="rh-num">{rating.toFixed(1)}</b>
              <Stars count={Math.round(rating)} />
              <small className={rtl ? "rh-ar" : undefined}>
                <bdi>{name}</bdi> · <bdi>{reviewCountLabel(product.review_count ?? quotes.length, locale)}</bdi>
              </small>
            </div>
          )}
        </div>
        <div className={`rh-scroller${ar}`}>
          {quotes.slice(0, props.count).map(({ id, quote }) => (
            <QuoteCard key={id} quote={quote} sub={about} reveal={false} />
          ))}
        </div>
      </section>
    </div>
  );
}

const definition: SectionDefinition<Props> = {
  type: "buyer_words",
  category: "trust",
  name: { en: "Buyer words", ar: "كلام الزباين" },
  description: {
    en: "Your most reviewed perfume, its rating and its newest approved reviews as cards to swipe. Real reviews only: shown once a perfume has an approved review.",
    ar: "أكثر عطر عندك عليه تقييمات، ويا تقييمه وأحدث التقييمات المعتمدة عليه ككارتات تنسحب. تقييمات حقيقية وبس: يظهر أول ما يصير عندك تقييم معتمد.",
  },
  thumbnail: "/sections/buyer_words.svg",
  valid_on: ["home", "about"],
  needsReviews: true,
  schema,
  defaultProps,
  render: BuyerWordsRender,
};

registerSection(definition);
export default definition;
