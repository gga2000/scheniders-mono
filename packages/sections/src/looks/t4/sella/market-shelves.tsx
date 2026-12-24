// =====================================================================
// Section — market_shelves
// =====================================================================
// The shop's categories as shelves: each a row of goods standing on one
// long shelf that slides sideways, the price on a yellow label clipped to
// its edge and the add button under it. A shop with no categories yet gets
// its products on plain shelves, so the page is full from the first day.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { readsRtl } from "../../../helpers/reading";
import { chromeString } from "../../../helpers/chrome-strings";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardAction } from "../shell/card-action";
import { categoryName } from "../shell/category-name";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { liveProducts, toTile } from "../shell/product-tile";
import { SHELVES_CSS } from "./market-shelves.styles";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** How many shelves at most. */
  shelves: z.number().int().min(1).max(12),
  /** How many products on one shelf. */
  per_shelf: z.number().int().min(3).max(16),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "دور بالسوق", en: "Walk the aisles", ku: "بە بازاڕدا بگەڕێ" },
  shelves: 6,
  per_shelf: 8,
};

interface Shelf {
  key: string;
  name: string;
  href: string;
  products: Product[];
}

export function stockShelves(props: Props, ctx: SectionRenderContext): Shelf[] {
  const live = liveProducts(ctx.products);
  const shelves = [...ctx.categories]
    .filter((c) => c.is_visible !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .map((c): Shelf => {
      const members = new Set(ctx.category_product_ids?.[c.id] ?? []);
      return {
        key: c.id,
        name: categoryName(c, ctx.runtime.locale),
        href: `/categories/${encodeURIComponent(c.slug)}`,
        products: live.filter((p) => members.has(p.id) || p.category_id === c.id).slice(0, props.per_shelf),
      };
    })
    .filter((shelf) => shelf.products.length > 0);
  if (shelves.length === 0) {
    const half = Math.max(4, Math.min(props.per_shelf, Math.ceil(live.length / 2)));
    for (let i = 0; i < live.length && shelves.length < 2; i += half) {
      shelves.push({ key: `shelf-${i}`, name: "", href: "/products", products: live.slice(i, i + half) });
    }
  }
  return shelves.slice(0, props.shelves);
}

function MarketShelvesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const shelves = stockShelves(props, ctx);
  if (shelves.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);
  return (
    <section className={cn("t4sh", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="shelves" css={SHELVES_CSS} />
      {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
      {shelves.map((shelf) => (
        <div key={shelf.key} className="t4sh-shelf">
          {shelf.name && (
            <div className="t4sh-top">
              <h3>{shelf.name}</h3>
              <StoreLink href={shelf.href}>{chromeString("see_all", locale)}</StoreLink>
            </div>
          )}
          <div className="t4sh-row">
            {shelf.products.map((product) => {
              const t = toTile(product);
              return (
                <article key={t.id} className={cn("t4sh-item", t.left === 0 && "t4sh-gone")}>
                  <div className="t4sh-shot">
                    {t.image && <Photo src={t.image} alt="" sizes="(max-width: 899px) 37vw, 15.5rem" className="object-contain" />}
                  </div>
                  <div className="t4sh-edge">
                    <Price price={t.price} compareAt={t.compareAt} locale={locale} className="t4m-label" />
                  </div>
                  <div className="t4sh-under">
                    <h4>
                      <StoreLink href={t.href}>{t.name}</StoreLink>
                    </h4>
                    <CardAction product={product} tile={t} locale={locale} className="t4m-act" />
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "market_shelves",
  category: "products",
  name: { en: "Market shelves", ar: "رفوف السوق" },
  description: {
    en: "Each category is a shelf that slides sideways, with yellow price labels on its edge and an add button per item.",
    ar: "كل قسم رف ينسحب بالعرض، والسعر على ليبل أصفر بحافة الرف، وزر إضافة لكل شي.",
  },
  thumbnail: "/sections/market_shelves.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: MarketShelvesRender,
};

registerSection(definition);
export default definition;
