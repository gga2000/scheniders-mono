// =====================================================================
// Section — piece_words
// =====================================================================
// What the merchant wrote about the piece: the description, then the
// product's own feature cards as short lines. It wears the page's colours
// and faces, so every look can place it. A product with neither draws
// nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";

const schema = z.object({ heading_i18n: i18nStringOptional });

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "عن القطعة", en: "About the piece", ku: "دەربارەی پارچەکە" },
};

function PieceWords({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const product = ctx.product;
  const locale = ctx.runtime.locale;
  const description = product?.description?.trim() ?? "";
  // The title block already prints the short description.
  const text = description === product?.short_description?.trim() ? "" : description;
  const points = (product?.feature_cards ?? []).filter((f) => f.title.trim());
  if (!text && points.length === 0) return null;
  const heading = product?.description_title || resolveI18n(props.heading_i18n, locale);
  return (
    <section data-piece-words className="px-4 py-bk-md">
      <div className={cn("mx-auto max-w-xl", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
        {heading && (
          <h2 data-i18n-field="heading_i18n" className="font-bk-display text-[20px] font-bold leading-[1.6] text-bk-ink">
            {heading}
          </h2>
        )}
        {text && <p className="mt-1 whitespace-pre-line font-bk-body text-base leading-[1.85] text-bk-ink">{text}</p>}
        {points.length > 0 && (
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
            {points.map((f) => (
              <div key={f.title}>
                <dt className="font-bk-body text-[15px] font-semibold leading-[1.7] text-bk-ink">{f.title}</dt>
                {f.body && <dd className="font-bk-body text-sm leading-[1.7] text-bk-ink-soft">{f.body}</dd>}
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "piece_words",
  category: "page",
  name: { en: "About the piece", ar: "عن القطعة" },
  description: {
    en: "The product's description and its feature cards in the page's own type. Hidden when the product has neither.",
    ar: "وصف المنتج وبطاقات مميزاته بنفس خط الصفحة. تختفي إذا المنتج ما عنده وصف ولا مميزات.",
  },
  thumbnail: "/sections/piece_words.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: PieceWords,
};

registerSection(definition);
export default definition;
