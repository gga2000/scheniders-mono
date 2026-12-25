// =====================================================================
// Section — product_stage
// =====================================================================
// The top of a product page as one piece: the photos, the name, the price,
// the options and the buy button, set in one of five scenes. The options
// and the buy button are the store's own (`pdp_variants`,
// `pdp_add_to_cart`), so stock, choices, the pinned bar and the cart work
// exactly as they do everywhere else; only the staging is new. On a
// computer the photos stay on one side while the buying side scrolls.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { discountPercent, formatPriceParts, formatSavings } from "../../helpers/format";
import { MaterialIcon } from "../../helpers/primitives";
import { cardName } from "../../helpers/product-name";
import { readsRtl } from "../../helpers/reading";
import { isBuyable } from "../../helpers/stock";
import { cn } from "../../helpers/utils";
import addToCart from "../../pdp_add_to_cart";
import variants from "../../pdp_variants";
import { LowStock, cardLine, say } from "./shared";
import { sizeFor } from "./mist/letters";
import { SunnyWall } from "./mist/sunlit";
import { StageGallery } from "./product_stage.lazy";

const schema = z.object({
  scene: z.enum(["sky", "sunlit", "counter", "patchwork", "toy_box"]),
  add_label_i18n: i18nStringSchema,
  whatsapp_label_i18n: i18nStringSchema,
  /** One short line under the buttons («تدفع من توصلك»). */
  note_i18n: i18nStringOptional,
  low_stock_threshold: z.number().int().min(0).max(99),
});

export type Props = z.infer<typeof schema>;
export type Scene = Props["scene"];

const defaultProps: Props = {
  scene: "sky",
  add_label_i18n: { ar: "أضف إلى السلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
  whatsapp_label_i18n: { ar: "اطلب عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" },
  note_i18n: { ar: "الدفع كاش من يوصلك الطلب", en: "Pay cash when it arrives", ku: "پارەدان لە کاتی گەیاندن" },
  low_stock_threshold: 3,
};

/** How each scene sets its words. */
const PLATE: Record<Scene, { name: string; price: string }> = {
  sky: { name: "text-[2.1rem] font-semibold leading-[1.25] lg:text-5xl lg:leading-[1.25]", price: "text-2xl font-medium" },
  sunlit: { name: "text-[length:var(--name)] font-black leading-[1.05] lg:text-[length:var(--name-lg)] lg:leading-none", price: "font-bk-display text-[2.1rem] font-black leading-none lg:text-[2.8rem]" },
  counter: { name: "text-[1.8rem] font-bold leading-[1.3] lg:text-[2.75rem]", price: "text-[1.9rem] font-bold" },
  patchwork: { name: "text-[2.1rem] font-bold leading-[1.4] lg:text-5xl lg:leading-[1.35]", price: "text-2xl font-semibold" },
  toy_box: { name: "text-[2.4rem] font-bold leading-[1.15] lg:text-6xl lg:leading-[1.2]", price: "text-[1.8rem] font-bold" },
};

/** How a scene sets its two sides on a computer: the photos lead on the
 *  reading side, or stand on the left, where the sunny wall is lit. */
const SIDES = {
  box: "lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:py-8",
  sunlit: "lg:grid-cols-2 lg:gap-16 lg:pb-52 lg:pt-32",
};

/** In the sun a name is as large as three lines of it can be. */
const sunnyName = (name: string) =>
  ({ "--name": sizeFor(name, 3, "(100vw - 2.5rem)", 1.9, 3.1), "--name-lg": sizeFor(name, 3, "32rem", 2.4, 5.5) }) as CSSProperties;

/** The shared buy box with its hard outlines off: the counter is a soft
 *  pill, and the bar that follows the shopper has a hairline over it. */
const CSS = `
.stage-buy .bg-bk-surface-alt{border:0!important;border-radius:var(--look-r,999px)!important;box-shadow:none!important}
.stage-buy .fixed{background:var(--bk-surface)!important;border-top:1px solid var(--bk-divider)!important;box-shadow:none!important}
.stage-buy [data-axes-stock]:empty{position:absolute}
`;

function ProductStageRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const plate = PLATE[props.scene];
  const now = formatPriceParts(p.price, locale);
  const off = discountPercent(p.price, p.compare_at_price);
  const saved = off === null ? null : formatSavings(p.compare_at_price ?? 0, p.price, locale);
  const line = cardLine(p);
  const note = resolveI18n(props.note_i18n, locale);
  const photos = [...new Set([p.image_url, ...(p.images ?? []), ...(p.gallery_urls ?? [])].filter((u): u is string => Boolean(u)))];
  const Variants = variants.render;
  const Add = addToCart.render;
  const sunlit = props.scene === "sunlit";
  return (
    <section data-product-stage={props.scene} className={cn("text-bk-ink", sunlit && "sunlit")}>
      <style href="bk-product-stage" precedence="bk-sections">{CSS}</style>
      {sunlit && <SunnyWall />}
      <div className={cn("mx-auto lg:grid lg:max-w-[84rem] lg:items-start lg:px-8", sunlit ? SIDES.sunlit : SIDES.box, rtl && !sunlit && "lg:[direction:rtl]")}>
        <div className="[direction:ltr] lg:sticky lg:top-6">
          <StageGallery
            productId={p.id}
            name={p.name}
            photos={photos}
            clip={isBuyable(p) ? p.clip : undefined}
            variantPhotos={Object.fromEntries((p.variants ?? []).flatMap((v) => (v.image_url ? [[v.id, v.image_url]] : [])))}
            scene={props.scene}
            locale={locale}
          />
        </div>
        <div className={cn("[direction:ltr]", sunlit ? cn("sunlit-words lg:w-full lg:max-w-[32rem]", rtl && "lg:ml-auto") : "lg:pt-6")}>
          <div className={cn("px-5 pt-6 lg:px-0 lg:pt-0", rtl ? "text-right" : "text-left")}>
            <h1 dir="auto" style={sunlit ? sunnyName(cardName(p)) : undefined} className={cn("font-bk-display text-balance", plate.name)}>{cardName(p)}</h1>
            {line && <p className="mt-1.5 text-pretty leading-relaxed text-bk-ink-soft lg:mt-3 lg:text-lg">{line}</p>}
            <p className={cn("mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums", rtl && "flex-row-reverse", plate.price)}>
              <span className={cn("inline-flex items-baseline gap-1.5", rtl && "flex-row-reverse")}>
                <bdi>{now.amount}</bdi>
                <span className="text-[0.55em] font-normal">{now.currency}</span>
              </span>
              {off !== null && (
                <s className="text-lg font-normal opacity-60">
                  <bdi>{formatPriceParts(p.compare_at_price ?? 0, locale).amount}</bdi>
                </s>
              )}
              {saved && <span className="text-base font-semibold text-bk-danger">{say(locale, `توفّر ${saved}`, `Save ${saved}`)}</span>}
            </p>
            <LowStock product={p} threshold={p.sold_by_variant ? 0 : props.low_stock_threshold} locale={locale} />
          </div>
          <div className="stage-buy pt-3 lg:[&_section]:px-0 [&_section>div]:max-w-none">
            <Variants props={{ ...variants.defaultProps, layout: "axes" }} ctx={ctx} />
            <Add
              props={{
                ...addToCart.defaultProps,
                primary_label_i18n: props.add_label_i18n,
                whatsapp_label_i18n: props.whatsapp_label_i18n,
                show_quantity_picker: true,
                sticky_on_mobile: true,
              }}
              ctx={ctx}
            />
            {note && (
              <p className={cn("flex items-center gap-2 px-5 pb-4 text-sm font-semibold lg:px-0", rtl && "flex-row-reverse")}>
                <MaterialIcon name="payments" className="text-xl" />
                {note}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_stage",
  category: "products",
  name: { en: "Product stage", ar: "مسرح المنتج" },
  description: {
    en: "Photos, name, price, options and the buy button as one scene, in five styles. On a computer the photos stay in view while the shopper chooses.",
    ar: "الصور والاسم والسعر والخيارات وزر الشراء بمشهد واحد، بخمس أشكال. على الكمبيوتر تبقى الصور كدام الزبون وهو يختار.",
  },
  thumbnail: "/sections/product_stage.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductStageRender,
};

registerSection(definition);
export default definition;
