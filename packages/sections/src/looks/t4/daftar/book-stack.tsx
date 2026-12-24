// =====================================================================
// Section — book_stack
// =====================================================================
// The shop as a pile of cloth-bound books in studio light. Every spine is a
// product: its name and price are stamped on the cloth, and it opens its
// page. The book at the bottom holds the whole shop. The books land one by
// one when the page opens. It needs no photo from the shop.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { MaterialIcon } from "../../../helpers/primitives";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { liveProducts, toTile } from "../shell/product-tile";
import { STACK_CSS } from "./book-stack.styles";
import { CLOTHS, LAST_CLOTH, type Cloth } from "./cloths";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  subheading_i18n: i18nStringOptional,
  /** What is stamped on the bottom book, the one with everything. */
  cta_label_i18n: i18nStringSchema,
  cta_href: z.string(),
  /** How many products are in the pile. */
  max_products: z.number().int().min(2).max(CLOTHS.length),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "ورق، حبر، وحكايات", en: "Paper, ink and stories", ku: "کاغەز، مەرەکەب، چیرۆک" },
  subheading_i18n: undefined,
  cta_label_i18n: { ar: "كل المتجر", en: "The whole shop", ku: "هەموو فرۆشگاکە" },
  cta_href: "/products",
  max_products: CLOTHS.length,
};

const COVER = "(max-width: 899px) 94vw, 656px";

function BookStackRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const books = liveProducts(ctx.products).slice(0, props.max_products).map(toTile);
  const line = resolveI18n(props.subheading_i18n, locale);
  const spine = (cloth: Cloth, fromFloor: number) => ({
    className: "t4bk-book",
    "data-foil": cloth.foil,
    style: { "--from-floor": fromFloor } as CSSProperties,
  });
  return (
    <section className={cn("t4bk", rtl && "[direction:rtl]")} data-rtl={rtl || undefined} style={{ "--books": books.length } as CSSProperties}>
      <LookStyle id="book-stack" css={STACK_CSS} />
      <div className="t4bk-words">
        <h1 data-i18n-field="heading_i18n">{resolveI18n(props.heading_i18n, locale)}</h1>
        {line && (
          <p className="t4bk-say" data-i18n-field="subheading_i18n">
            {line}
          </p>
        )}
      </div>
      <ul className="t4bk-pile">
        {books.map((book, i) => {
          const cloth = CLOTHS[i % CLOTHS.length];
          return (
            <li key={book.id} {...spine(cloth, books.length - i)}>
              <StoreLink href={book.href}>
                <Photo src={cloth.image} alt="" sizes={COVER} priority className="object-fill" />
                <span className="t4bk-title">{book.name}</span>
                <Price price={book.price} locale={locale} className="t4bk-price" />
              </StoreLink>
            </li>
          );
        })}
        <li {...spine(LAST_CLOTH, 0)}>
          <StoreLink href={props.cta_href || "/products"}>
            <Photo src={LAST_CLOTH.image} alt="" sizes={COVER} priority className="object-fill" />
            <span className="t4bk-title" data-i18n-field="cta_label_i18n">
              {resolveI18n(props.cta_label_i18n, locale)}
            </span>
            <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="t4bk-price" />
          </StoreLink>
        </li>
      </ul>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "book_stack",
  category: "hero",
  name: { en: "Pile of books", ar: "كومة كتب" },
  description: {
    en: "Products as cloth-bound books in a pile, with the name and price stamped on each spine.",
    ar: "المنتجات كتب بغلاف قماش فوق بعضها، واسم كل منتج وسعره مطبوع على كعبه.",
  },
  thumbnail: "/sections/book_stack.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: BookStackRender,
};

registerSection(definition);
export default definition;
