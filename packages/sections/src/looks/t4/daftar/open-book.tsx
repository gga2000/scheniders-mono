// =====================================================================
// Section — open_book
// =====================================================================
// A real open book whose pages are the shop's contents: every category a
// chapter, every product a line that runs in dots to its price, where the
// page number would be. The fastest way through a small shop.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { toTile } from "../shell/product-tile";
import { stockedCategories } from "../shell/stocked-categories";
import { chaptersOf } from "./chapters";
import { BOOK_CSS } from "./open-book.styles";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Lines under each category at most. */
  per_shelf: z.number().int().min(2).max(12),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "الفهرس", en: "Contents", ku: "ناوەڕۆک" },
  per_shelf: 6,
};

/** What fits on a page at a size one can read. */
const PAGE_LINES = 16;

function OpenBookRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const chapters = chaptersOf(stockedCategories(ctx), { perChapter: props.per_shelf, lines: PAGE_LINES });
  if (chapters.length === 0) return null;
  return (
    <section className={cn("t4ob", rtl && "[direction:rtl]")} data-rtl={rtl || undefined}>
      <LookStyle id="open-book" css={BOOK_CSS} />
      <div className="t4ob-page">
        <div className="t4ob-photo t4ob-tall">
          <Photo src="/example-products/looks/t4_daftar/open-book.webp" alt="" sizes="(max-width: 759px) 230vw, 1px" className="object-fill" />
        </div>
        <div className="t4ob-photo t4ob-wide">
          <Photo src="/example-products/looks/t4_daftar/open-book-wide.webp" alt="" sizes="(max-width: 759px) 1px, 1500px" className="object-fill" />
        </div>
        <h2 data-i18n-field="heading_i18n">{resolveI18n(props.heading_i18n, locale)}</h2>
        {chapters.map((chapter) => (
          <div key={chapter.key} className="t4ob-chapter">
            {chapter.name && (
              <h3>
                <StoreLink href={chapter.href}>{chapter.name}</StoreLink>
              </h3>
            )}
            <ul>
              {chapter.products.map(toTile).map((t) => (
                <li key={t.id}>
                  <StoreLink href={t.href}>
                    <span className={cn(t.left === 0 && "t4ob-gone")}>{t.name}</span>
                    <i />
                    <Price price={t.price} locale={locale} />
                  </StoreLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "open_book",
  category: "products",
  name: { en: "Open book", ar: "كتاب مفتوح" },
  description: {
    en: "An open book with your categories as chapters and every product on a line that ends at its price.",
    ar: "كتاب مفتوح: كل قسم فصل، وكل منتج سطر منقّط يوصل لسعره.",
  },
  thumbnail: "/sections/open_book.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: OpenBookRender,
};

registerSection(definition);
export default definition;
