// =====================================================================
// Section — shelf_rows
// =====================================================================
// Products standing on real shelves: each shelf is a coloured board, the
// boxes and bottles stand on it, and the price hangs from its edge on a
// label, the way a pharmacy does it. A shelf per category when the store
// has them; otherwise its products fill the shelves in order. Photos on a
// white ground melt into the wall behind them.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, ProductPhoto, productHref, say } from "../shared";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  max_shelves: z.number().int().min(1).max(5),
  products_per_shelf: z.number().int().min(3).max(10),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "على الرف", en: "On the shelf", ku: "لەسەر ڕەف" },
  max_shelves: 3,
  products_per_shelf: 8,
};

const BOARD = ["#f7c815", "#ee6147", "#5fbf95", "#2f8fdc", "#f58a1f"];

interface Shelf {
  title: string;
  href: string | null;
  products: Product[];
}

export function buildShelves(props: Props, ctx: SectionRenderContext): Shelf[] {
  const live = ctx.products.filter((p) => !p.is_archived);
  const byId = new Map(live.map((p) => [p.id, p]));
  const own = ctx.categories
    .map((c) => ({
      title: c.name,
      href: `/categories/${encodeURIComponent(c.slug ?? c.id)}`,
      products: (ctx.category_product_ids?.[c.id] ?? []).map((id) => byId.get(id)).filter((p): p is Product => p !== undefined),
    }))
    .filter((s) => s.products.length >= 3);
  if (own.length > 0) {
    return own.slice(0, props.max_shelves).map((s) => ({ ...s, products: s.products.slice(0, props.products_per_shelf) }));
  }
  if (live.length === 0) return [];
  const per = Math.min(4, props.products_per_shelf);
  const count = Math.min(props.max_shelves, Math.max(1, Math.floor(live.length / per)));
  return Array.from({ length: count }, (_, i) => ({ title: "", href: null, products: live.slice(i * per, (i + 1) * per) }));
}

function ShelfRowsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const shelves = buildShelves(props, ctx);
  if (shelves.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);
  return (
    <section className={cn("bg-[#e3f1ea] pb-10 pt-10 text-bk-ink lg:pb-16 lg:pt-16", rtl ? "text-right" : "text-left")}>
      <div className="mx-auto max-w-6xl lg:px-8">
        {heading && <h2 className="px-5 pb-2 font-bk-display text-[2.1rem] font-bold leading-tight lg:px-0 lg:text-5xl">{heading}</h2>}
        {shelves.map((s, i) => {
          const board = BOARD[i % BOARD.length];
          return (
            <div key={s.href ?? i} className={s.title ? "pt-6" : "pt-3"}>
              {s.title && s.href && (
                <StoreLink href={s.href} className={cn("flex min-h-11 items-center justify-between px-5 lg:px-0", rtl && "flex-row-reverse")}>
                  <span className="text-xl font-bold">{s.title}</span>
                  <span className="text-sm font-semibold underline underline-offset-4">{say(locale, "شوف الكل", "See all")}</span>
                </StoreLink>
              )}
              <div className="relative">
                {/* The board runs the whole wall; the products scroll along it. */}
                <span aria-hidden="true" className="absolute inset-x-0 top-[calc(min(44vw,15rem)-0.4rem)] h-4 shadow-[0_10px_14px_-6px_rgb(8_57_44/0.35)] lg:rounded-sm" style={{ backgroundColor: board }} />
                <ul className={cn("hide-scrollbar relative flex snap-x gap-1 overflow-x-auto px-3 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0", rtl && "[direction:rtl]")}>
                  {s.products.map((p) => (
                    <li key={p.id} className="flex w-[44vw] max-w-[15rem] shrink-0 snap-start flex-col lg:w-auto lg:max-w-none lg:items-center">
                      <StoreLink href={productHref(p)} aria-label={p.name} className="group relative block h-[min(44vw,15rem)] w-full">
                        <span className="absolute inset-x-2 -bottom-[7%] top-0 mix-blend-multiply [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,#000_18%,#000_82%,transparent),linear-gradient(transparent,#000_22%)] transition-[translate] duration-bk-base group-hover:-translate-y-1.5 motion-reduce:transition-none">
                          <ProductPhoto product={p} sizes="(min-width:1024px) 280px, 44vw" className="object-contain object-bottom" />
                        </span>
                      </StoreLink>
                      <div className="mx-1.5 mt-2.5 flex flex-1 flex-col bg-[#fffef6] p-2.5 shadow-[0_3px_8px_rgb(8_57_44/0.14)] lg:w-[90%]">
                        <StoreLink href={productHref(p)} className="line-clamp-2 flex-1 text-[0.9rem] font-medium leading-snug">{cardName(p)}</StoreLink>
                        <div className="mt-2 flex items-center justify-between gap-1">
                          <LookPrice product={p} locale={locale} className="text-lg font-bold leading-tight" />
                          <CardBuy product={p} locale={locale} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "shelf_rows",
  category: "products",
  name: { en: "Products on shelves", ar: "منتجات على الرف" },
  description: {
    en: "Products stand on coloured shelves with the price on the shelf edge, one shelf per category. Best with photos on a white background.",
    ar: "المنتجات واكفة على رفوف ملوّنة والسعر على حافة الرف، رف لكل قسم. أحلى وية الصور اللي خلفيتها بيضا.",
  },
  thumbnail: "/sections/shelf_rows.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: ShelfRowsRender,
};

registerSection(definition);
export default definition;
