// =====================================================================
// Section — contents_page
// =====================================================================
// The table of contents: every category a chapter, every product a line
// that runs in dots to its price, where the page number would be. It is
// the fastest way through a small shop: all of it on one page.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { categoryName } from "../shell/category-name";
import { LookStyle } from "../shell/look-style";
import { Price } from "../shell/price";
import { liveProducts, toTile } from "../shell/product-tile";
import { CONTENTS_CSS } from "./contents-page.styles";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Lines under each category at most. */
  per_shelf: z.number().int().min(2).max(20),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "الفهرس", en: "Contents", ku: "ناوەڕۆک" },
  per_shelf: 8,
};

interface Chapter {
  key: string;
  name: string;
  href: string;
  products: Product[];
}

export function chaptersOf(props: Props, ctx: SectionRenderContext): Chapter[] {
  const live = liveProducts(ctx.products);
  const chapters = [...ctx.categories]
    .filter((c) => c.is_visible !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .map((c): Chapter => {
      const members = new Set(ctx.category_product_ids?.[c.id] ?? []);
      return {
        key: c.id,
        name: categoryName(c, ctx.runtime.locale),
        href: `/categories/${encodeURIComponent(c.slug)}`,
        products: live.filter((p) => members.has(p.id) || p.category_id === c.id).slice(0, props.per_shelf),
      };
    })
    .filter((c) => c.products.length > 0);
  if (chapters.length > 0 || live.length === 0) return chapters;
  return [{ key: "all", name: "", href: "/products", products: live.slice(0, props.per_shelf) }];
}

function ContentsPageRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const chapters = chaptersOf(props, ctx);
  if (chapters.length === 0) return null;
  return (
    <section className={cn("t4cp", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="contents-page" css={CONTENTS_CSS} />
      <div className="t4cp-in">
        <h2 data-i18n-field="heading_i18n">{resolveI18n(props.heading_i18n, locale)}</h2>
        <div>
          {chapters.map((chapter) => (
            <div key={chapter.key}>
              {chapter.name && (
                <h3>
                  <StoreLink href={chapter.href}>{chapter.name}</StoreLink>
                </h3>
              )}
              <ul>
                {chapter.products.map((product) => {
                  const t = toTile(product);
                  return (
                    <li key={t.id}>
                      <StoreLink href={t.href}>
                        <span className={cn(t.left === 0 && "t4cp-gone")}>{t.name}</span>
                        <i />
                        <Price price={t.price} locale={locale} />
                      </StoreLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "contents_page",
  category: "products",
  name: { en: "Table of contents", ar: "فهرس المتجر" },
  description: {
    en: "Every category as a chapter and every product as a line that runs in dots to its price.",
    ar: "كل قسم فصل، وكل منتج سطر منقّط يوصل لسعره، مثل فهرس الكتاب.",
  },
  thumbnail: "/sections/contents_page.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: ContentsPageRender,
};

registerSection(definition);
export default definition;
