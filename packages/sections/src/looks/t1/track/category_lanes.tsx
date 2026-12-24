// =====================================================================
// Section — category_lanes
// =====================================================================
// The shop's sections as wide lanes, each name painted as large as its lane
// takes, with a photo from that section at the finish end. Counts and photos
// come from live products; a section with nothing in it has no lane, and a
// shop with fewer than two sections draws nothing.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { wordLength } from "./card";
import { pieces, trackString } from "./strings";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  limit: z.number().int().min(2).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = { heading_i18n: undefined, limit: 6 };

const CSS = `
.tk-cats{--ln:4px;--paint:var(--bk-ink,#f7f2e8);color:var(--paint);border-top:var(--ln) solid var(--paint)}
.tk-cats-head{padding:14px 16px;font-family:var(--bk-font-display);font-weight:900;font-size:22px;text-align:start;border-bottom:var(--ln) solid var(--paint)}
.tk-cat{display:grid;grid-template-columns:minmax(0,1fr) 112px;height:112px;border-bottom:var(--ln) solid var(--paint)}
.tk-cat-words{display:flex;min-width:0;flex-direction:column;justify-content:center;padding-inline:16px;container-type:inline-size;text-align:start}
.tk-cat-name{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(24px,calc(100cqw/(var(--len)*.62)),56px);line-height:1.2;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.tk-cat-count{font-weight:600;font-size:14px}
.tk-cat-photo{position:relative;overflow:hidden;border-inline-start:var(--ln) solid var(--paint);background:var(--bk-surface-alt)}
.tk-cat:focus-visible{outline:3px solid var(--paint);outline-offset:-8px}
@media (min-width:1024px){
.tk-cats{--ln:6px}
.tk-cats-head{padding:20px 40px;font-size:32px}
.tk-cat{grid-template-columns:minmax(0,1fr) calc(25% - var(--ln)*.75);height:176px}
.tk-cat-words{flex-direction:row;align-items:center;justify-content:space-between;gap:32px;padding-inline:40px}
.tk-cat-name{font-size:clamp(48px,calc(80cqw/(var(--len)*.62)),128px);line-height:1.15;-webkit-line-clamp:1}
.tk-cat-count{font-size:20px;white-space:nowrap}
}
@media (hover:hover){.tk-cat{transition:background-color .15s,color .15s}.tk-cat:hover{background:var(--paint);color:var(--bk-surface)}}
`;

function CategoryLanes({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const lanes = ctx.categories
    .map((c) => {
      const inside = ctx.products.filter((p) => ctx.category_product_ids?.[c.id]?.includes(p.id) || p.category_id === c.id);
      return {
        id: c.id,
        href: `/categories/${encodeURIComponent(c.slug ?? c.id)}`,
        name: c.name,
        count: ctx.category_product_ids?.[c.id]?.length ?? inside.length,
        image: c.image_url ?? inside.find((p) => p.image_url)?.image_url ?? null,
      };
    })
    .filter((c) => c.count > 0)
    .slice(0, props.limit);
  if (lanes.length < 2) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  return (
    <nav data-category-lanes aria-label={heading || trackString("sections", locale)} className={cn("tk-cats", readsRtl(locale) && "[direction:rtl]")}>
      <style href="bk-category-lanes" precedence="bk-sections">
        {CSS}
      </style>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="tk-cats-head">
          {heading}
        </h2>
      )}
      {lanes.map((c) => (
        <StoreLink key={c.id} href={c.href} className="tk-cat">
          <span className="tk-cat-words">
            <span className="tk-cat-name" style={{ "--len": wordLength(c.name) } as CSSProperties}>
              {c.name}
            </span>
            <span className="tk-cat-count">{pieces(c.count, locale)}</span>
          </span>
          <span className="tk-cat-photo">
            {c.image && (
              <Image
                src={c.image}
                alt=""
                fill
                sizes="(min-width: 1024px) 25vw, 112px"
                unoptimized={!isOptimizableImageHost(c.image)}
                className="object-cover"
              />
            )}
          </span>
        </StoreLink>
      ))}
    </nav>
  );
}

const definition: SectionDefinition<Props> = {
  type: "category_lanes",
  category: "products",
  name: { en: "Category lanes", ar: "خطوط الأقسام" },
  description: {
    en: "Every section of the shop as a wide painted lane with its name, count and a photo.",
    ar: "كل قسم بخط عريض: اسمه كبير، عدد قطعه وصورة منه.",
  },
  thumbnail: "/sections/category_lanes.svg",
  valid_on: ["home", "category", "search"],
  schema,
  defaultProps,
  render: CategoryLanes,
};

registerSection(definition);
export default definition;
