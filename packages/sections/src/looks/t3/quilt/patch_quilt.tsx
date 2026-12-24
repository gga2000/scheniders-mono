// =====================================================================
// Section — patch_quilt
// =====================================================================
// The home page as a quilt: words, photos, products and plain cloth sewn
// edge to edge with a running stitch, no gaps and no cards. A thread is
// drawn through the words once. Where the shop has fewer products, printed
// cloth fills the patch, so the quilt never has a hole.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { cardName } from "../../../helpers/product-name";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { chooseProducts, FillPhoto, LookPrice, ProductPhoto, productHref } from "../shared";
import { FABRIC_CSS } from "./fabric";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  sub_i18n: i18nStringOptional,
  image_url: urlString.optional(),
  button_label_i18n: i18nStringSchema,
  button_href: urlString,
  /** Products for the patches, in order; empty takes the store's first. */
  product_ids: z.array(z.string()).max(5),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "كل قطعة بحنيّة", en: "Every piece with care", ku: "هەر پارچەیەک بە خۆشەویستی" },
  sub_i18n: { ar: "لأول سنة، ولأول كلشي.", en: "For the first year, and every first." },
  image_url: "",
  button_label_i18n: { ar: "شوف كلشي", en: "See everything", ku: "هەمووی ببینە" },
  button_href: "/products",
  product_ids: [],
};

const CSS = `${FABRIC_CSS}
@keyframes sew{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.sew-path{stroke-dasharray:1;animation:sew 2.6s .3s cubic-bezier(.4,.1,.3,1) both}
@media (prefers-reduced-motion:reduce){.sew-path{animation:none}}
`;

function ProductPatch({ product, locale, className }: { product: Product | undefined; locale: SectionRenderContext["runtime"]["locale"]; className?: string }) {
  if (!product) return null;
  return (
    <StoreLink href={productHref(product)} aria-label={product.name} className={cn("patch group relative block overflow-hidden bg-bk-surface-alt", className)}>
      <ProductPhoto product={product} sizes="(min-width:1024px) 17vw, 50vw" className="transition-transform duration-700 group-hover:scale-105 group-active:scale-[1.03] motion-reduce:transition-none" />
      <span className="absolute inset-x-4 bottom-4 z-[3] flex">
        <span className={cn("max-w-full bg-[#fffaf0] px-2.5 py-1 text-[#1f2b4d] shadow-[0_2px_4px_rgb(31_43_77/0.25)]", readsRtl(locale) ? "ms-auto text-right" : "text-left")}>
          <span className="line-clamp-1 text-[0.82rem] font-semibold">{cardName(product)}</span>
          <LookPrice product={{ price: product.price }} locale={locale} className="text-[0.82rem]" />
        </span>
      </span>
    </StoreLink>
  );
}

function PatchQuiltRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const products = chooseProducts(props.product_ids, ctx, 5);
  const sub = resolveI18n(props.sub_i18n, locale);
  // [grid place on a computer, on a phone]. A patch with no product is cloth.
  const spots = [
    "lg:col-start-5 lg:row-start-1",
    "lg:col-start-6 lg:row-start-2",
    "lg:col-start-1 lg:row-start-3",
    "lg:col-start-3 lg:row-start-3",
    "hidden lg:block lg:col-start-5 lg:row-start-3",
  ];
  return (
    <section className="bg-bk-surface text-bk-ink">
      <style href="bk-patch-quilt" precedence="bk-sections">{CSS}</style>
      <div className={cn("grid auto-rows-[minmax(50vw,auto)] grid-cols-2 overflow-hidden lg:auto-rows-[minmax(16.667vw,auto)] lg:grid-cols-6", rtl && "[direction:rtl]")}>
        <div className={cn("patch col-span-2 flex flex-col justify-center bg-bk-primary px-7 py-6 text-bk-on-primary lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:px-12", rtl ? "text-right" : "text-left")}>
          <h1 className="font-bk-display text-[clamp(2.6rem,12.6vw,3.4rem)] font-bold leading-[1.35] text-balance lg:text-[5.2vw] lg:leading-[1.3]">{resolveI18n(props.heading_i18n, locale)}</h1>
          <svg aria-hidden="true" viewBox="0 0 300 26" className={cn("my-1 h-5 w-56 overflow-visible lg:my-4 lg:h-8 lg:w-80", !rtl && "-scale-x-100")} fill="none">
            <mask id="sew-mask">
              <path pathLength={1} className="sew-path" d="M298 12C262 -4 240 28 204 13S150 -2 118 14 60 26 34 10 12 8 4 14" stroke="#fffaf0" strokeWidth={10} />
            </mask>
            <path mask="url(#sew-mask)" d="M298 12C262 -4 240 28 204 13S150 -2 118 14 60 26 34 10 12 8 4 14" stroke="#f1d58a" strokeWidth={3} strokeLinecap="round" strokeDasharray="11 8" />
          </svg>
          {sub && <p className="text-[1.05rem] leading-relaxed opacity-95 lg:text-2xl">{sub}</p>}
        </div>
        <div className={cn("patch relative col-span-2 row-span-2 lg:col-start-3 lg:row-start-1", !props.image_url && "print-gingham")}>
          {props.image_url && <FillPhoto src={props.image_url} sizes="(min-width:1024px) 34vw, 100vw" priority className="object-[60%_80%]" />}
        </div>
        {spots.map((spot, i) =>
          products[i] ? (
            <ProductPatch key={i} product={products[i]} locale={locale} className={cn(spot, i === 0 && "order-1", i > 0 && "order-3")} />
          ) : (
            <span key={i} aria-hidden="true" className={cn("patch block", ["print-stripe", "print-dots", "print-stripe", "bg-[#eec2b5]", "print-gingham"][i], spot, i === 0 ? "order-1" : "order-3")} />
          ),
        )}
        <StoreLink href={props.button_href} className={cn("patch patch-ink order-2 flex flex-col justify-between bg-bk-accent p-6 text-bk-on-accent lg:col-start-2 lg:row-start-3 lg:p-8", rtl ? "text-right" : "text-left")}>
          <span className="font-bk-display text-3xl font-bold leading-snug lg:text-[2.6vw] lg:leading-snug">{resolveI18n(props.button_label_i18n, locale)}</span>
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="self-end text-4xl" />
        </StoreLink>
        <span aria-hidden="true" className="patch print-gingham order-3 lg:col-start-6 lg:row-start-1" />
        <span aria-hidden="true" className="patch print-stripe hidden lg:col-start-5 lg:row-start-2 lg:block" />
        <span aria-hidden="true" className="patch print-dots hidden lg:col-start-4 lg:row-start-3 lg:block" />
        <span aria-hidden="true" className="patch hidden bg-[#b9c9a8] lg:col-start-6 lg:row-start-3 lg:block" />
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "patch_quilt",
  category: "hero",
  name: { en: "Patchwork quilt", ar: "لحاف القطع" },
  description: {
    en: "Your words, a photo and your products sewn together like a quilt. Printed cloth fills any empty patch.",
    ar: "كلماتك وصورة ومنتجاتك متخيطة سوة مثل اللحاف. وأي قطعة فارغة يصير بيها قماش.",
  },
  thumbnail: "/sections/patch_quilt.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: PatchQuiltRender,
};

registerSection(definition);
export default definition;
