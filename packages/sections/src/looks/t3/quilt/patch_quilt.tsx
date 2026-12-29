// =====================================================================
// Section — patch_quilt
// =====================================================================
// The way into a baby shop: one calm photo with the shop's words on its
// linen, and under it the first products sewn edge to edge, each with a
// small cloth label. No gaps and no cards, the photos are the quilt.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { chooseProducts, LookPrice, ProductPhoto, productHref, ScenePhoto, wideOf } from "../shared";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  sub_i18n: i18nStringOptional,
  /** A tall photo, plain at the top, where the words stand. */
  image_url: urlString,
  /** The same scene in landscape, plain on the right. */
  image_wide_url: urlString.optional(),
  button_label_i18n: i18nStringSchema,
  button_href: urlString,
  /** Products for the patches, in order; empty takes the store's first. */
  product_ids: z.array(z.string()).max(4),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "أول ملابسه، وأول ألعابه", en: "First clothes, first toys", ku: "یەکەم جل، یەکەم یاری" },
  sub_i18n: { ar: "كل شي للطفل بمكان واحد", en: "Everything for baby in one place" },
  image_url: "/example-products/looks/t3_quilt/hero.webp",
  image_wide_url: "/example-products/looks/t3_quilt/hero-wide.webp",
  button_label_i18n: { ar: "شوف المنتجات", en: "See the products", ku: "بەرهەمەکان ببینە" },
  button_href: "/products",
  product_ids: [],
};

const CSS = `
.patch-tile::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 0 .5px rgb(31 43 77/.16),inset 0 0 18px rgb(31 43 77/.09);pointer-events:none}
`;

function PatchQuiltRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  // With nothing picked, a full shop shows four that the sections below do
  // not open with. An even number, so the quilt never has a hole.
  const live = chooseProducts(props.product_ids, ctx, 8);
  const chosen = live.length === 8 ? live.slice(4) : live.slice(0, 4);
  const products = chosen.slice(0, chosen.length - (chosen.length % 2));
  const sub = resolveI18n(props.sub_i18n, locale);
  const side = rtl ? "text-right" : "text-left";
  return (
    <section data-patch-quilt="" className="bg-bk-surface text-bk-ink">
      <style href="bk-patch-quilt" precedence="bk-sections">{CSS}</style>
      <div className="relative isolate flex h-[min(86svh,46rem)] min-h-[36rem] overflow-hidden lg:h-[min(84svh,50rem)] lg:items-center">
        <ScenePhoto src={props.image_url} wide={wideOf(props.image_url, props.image_wide_url)} priority className="-z-10 object-bottom" />
        <div className={cn("mx-auto flex w-full max-w-[86rem] flex-col items-end px-6 pt-9 lg:px-14 lg:pt-0", side)}>
          <div className={cn("flex w-full flex-col lg:w-[44%]", rtl ? "items-end" : "items-start")}>
            <h1 className="font-bk-display text-[2.75rem] font-bold leading-[1.35] text-balance lg:text-[4.75rem] lg:leading-[1.3]">{resolveI18n(props.heading_i18n, locale)}</h1>
            {sub && <p className="mt-1 text-[1.05rem] lg:mt-3 lg:text-xl">{sub}</p>}
            <StoreLink href={props.button_href} className={cn("mt-5 inline-flex min-h-14 items-center rounded-[var(--look-r,0.75rem)] bg-bk-primary px-8 text-[1.05rem] font-semibold text-bk-on-primary lg:mt-8 lg:min-h-14 lg:px-10", PRESSABLE)}>
              {resolveI18n(props.button_label_i18n, locale)}
            </StoreLink>
          </div>
        </div>
      </div>
      {products.length > 0 && (
        <ul className={cn("grid grid-cols-2", products.length > 2 && "lg:grid-cols-4", rtl && "[direction:rtl]")}>
          {products.map((p) => (
            <li key={p.id}>
              <StoreLink href={productHref(p)} aria-label={p.name} className={cn("patch-tile group relative block overflow-hidden bg-bk-surface-alt", products.length > 2 ? "aspect-square" : "aspect-square lg:aspect-[2/1]")}>
                <ProductPhoto product={p} sizes="(min-width:1024px) 25vw, 50vw" className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />
                <span className="absolute inset-x-2.5 bottom-2.5 z-[1] flex lg:inset-x-5 lg:bottom-5">
                  <span className={cn("max-w-full rounded-lg bg-[#fffdf8] px-3 py-1.5 text-[#1f2b4d] lg:px-4 lg:py-2.5", side)}>
                    <span className="line-clamp-1 text-[0.9rem] font-semibold leading-snug lg:text-base">{cardName(p)}</span>
                    <LookPrice product={{ price: p.price }} locale={locale} className="text-[0.85rem] lg:text-[0.95rem]" />
                  </span>
                </span>
              </StoreLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "patch_quilt",
  category: "hero",
  name: { en: "Patchwork quilt", ar: "لحاف القطع" },
  description: {
    en: "Your words on a large photo, and your first products sewn together under it like a quilt.",
    ar: "كلماتك على صورة كبيرة، وجواها أول منتجاتك متخيطة سوة مثل اللحاف.",
  },
  thumbnail: "/sections/patch_quilt.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: PatchQuiltRender,
};

registerSection(definition);
export default definition;
