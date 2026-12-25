// =====================================================================
// Section — box_inside (the Boxes product page)
// =====================================================================
// What the merchant wrote about the piece, printed on a blue box beside
// the dark one that holds the photo: the description, then the product's
// own feature cards as short lines. A product with neither draws nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";

const schema = z.object({ heading_i18n: i18nStringOptional });

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "عن القطعة", en: "About the piece", ku: "دەربارەی پارچەکە" },
};

function BoxInsideRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const product = ctx.product;
  const locale = ctx.runtime.locale;
  const description = product?.description?.trim() ?? "";
  // The label above already prints the short description.
  const text = description === product?.short_description?.trim() ? "" : description;
  const features = (product?.feature_cards ?? []).filter((f) => f.title.trim());
  if (!text && features.length === 0) return null;
  const heading = product?.description_title || resolveI18n(props.heading_i18n, locale);
  return (
    <section data-box-inside className="mx-auto max-w-[38rem] px-4 pt-6 lg:max-w-none lg:px-0">
      <div className={cn("overflow-hidden rounded-[3px] bg-bk-accent text-bk-on-accent", readsRtl(locale) && "[direction:rtl]")}>
        <div aria-hidden="true" className="h-3 bg-[color-mix(in_srgb,var(--bk-accent)_78%,var(--bk-surface-alt))] shadow-[0_2px_3px_rgb(0_0_0/0.28)]" />
        <div className="px-5 pb-5 pt-4 lg:px-7 lg:pb-7 lg:pt-5">
          {heading && <h2 className="font-bk-display text-[23px] font-bold leading-snug lg:text-[27px]">{heading}</h2>}
          {text && <p className="mt-1 whitespace-pre-line font-bk-body text-[15px] font-medium leading-[1.85] lg:text-[16px]">{text}</p>}
          {features.length > 0 && (
            <dl className="mt-4 grid gap-x-6 gap-y-3 border-t-[1.5px] border-bk-ink pt-3.5 sm:grid-cols-2">
              {features.map((f) => (
                <div key={f.title}>
                  <dt className="font-bk-display text-[17px] font-semibold leading-normal">{f.title}</dt>
                  {f.body && <dd className="font-bk-body text-[14px] font-medium leading-relaxed">{f.body}</dd>}
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "box_inside",
  category: "page",
  name: { en: "Printed on the box", ar: "مكتوب على العلبة" },
  description: {
    en: "The product's description and its feature cards, printed on a blue box. Hidden when the product has neither.",
    ar: "وصف المنتج وبطاقات مميزاته مكتوبة على علبة زرقاء. تختفي إذا المنتج ما عنده وصف ولا مميزات.",
  },
  thumbnail: "/sections/box_inside.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: BoxInsideRender,
};

registerSection(definition);
export default definition;
