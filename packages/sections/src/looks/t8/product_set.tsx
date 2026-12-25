// =====================================================================
// Section — product_set
// =====================================================================
// The top of a product page, its photos in the look's own frame: the back of
// a phone whose camera lenses are the other photos, a window on a screen…
// Beside it, or under it on a phone, is everything needed to buy
// (../t6/buying).
// =====================================================================

import type { ComponentType, CSSProperties } from "react";
import { z } from "zod";
import { formatPriceParts } from "../../helpers/format";
import { readsRtl } from "../../helpers/reading";
import { isBuyable } from "../../helpers/stock";
import { cn } from "../../helpers/utils";
import { i18nStringOptional, i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { BUYING_CSS, Buying, type NameType } from "../t6/buying";
import type { FrameProps } from "./gallery";
import { SlotFrame } from "./dugma/slot_frame.lazy";
import { BatteryFrame } from "./fuse/battery_frame.lazy";
import { PlayerFrame } from "./sammia/player_frame.lazy";
import { WindowFrame } from "./shasha/window_frame.lazy";
import { CaseFrame } from "./takka/case_frame.lazy";

const schema = z.object({
  frame: z.enum(["case", "window", "player", "battery", "slot"]),
  add_label_i18n: i18nStringSchema,
  whatsapp_label_i18n: i18nStringSchema,
  /** One short line under the buttons («تدفع من توصلك»). */
  note_i18n: i18nStringOptional,
  low_stock_threshold: z.number().int().min(0).max(99),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  frame: "case",
  add_label_i18n: { ar: "أضف إلى السلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
  whatsapp_label_i18n: { ar: "اطلب عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" },
  note_i18n: { ar: "الدفع كاش من يوصلك الطلب", en: "Pay cash when it arrives", ku: "پارەدان لە کاتی گەیاندن" },
  low_stock_threshold: 3,
};

interface Dress extends NameType {
  Frame: ComponentType<FrameProps>;
  /** On a computer, how wide the frame is for its height, and with a single
   *  photo in it. */
  wide: number;
  alone?: number;
  /** What the options and the buttons wear. */
  css?: string;
}

/** An option as an app on a home screen: a phone's name on a square tile. */
const TILES = `
.set-case [data-variant-axes] .flex-wrap{display:grid;grid-template-columns:repeat(auto-fill,minmax(4.6rem,1fr));gap:.6rem}
.set-case [data-axis-value]:not(:has([aria-hidden])){height:auto;min-width:0;aspect-ratio:1;padding:.3rem;border:0;border-radius:27%;font-size:.8125rem;line-height:1.25;white-space:normal;text-wrap:balance}
.set-case [data-axis-value][aria-pressed=false]:not(:has([aria-hidden])){background:var(--bk-surface-alt)!important}
@media (min-width:1024px){.set-case [data-variant-axes] .flex-wrap{grid-template-columns:repeat(auto-fill,minmax(5.75rem,1fr))}.set-case [data-axis-value]:not(:has([aria-hidden])){font-size:.9375rem}}
`;

/** On a computer the whole frame stands on the first screen, under the menu,
 *  and starts where the menu does. */
const ROOM = `
@media (min-width:1024px){.set-photo{--frame:max(33rem,min(100svh - 11.25rem,58rem,62vw));position:sticky;top:1.5rem;flex:none;width:min(54%,calc(var(--frame)*var(--wide)))}}
@media (min-width:1024px) and (max-height:700px){[data-product-set] h1{--most:3.4rem;--tall:8.4rem}}
`;

const DRESS: Record<Props["frame"], Dress> = {
  case: { Frame: CaseFrame, wide: 0.96, css: TILES, name: "font-extrabold", leading: 1.2, stretch: [1.04, 1.1] },
  window: { Frame: WindowFrame, wide: 1.16, alone: 1, name: "font-black", leading: 1.2, stretch: [0.95, 1.08] },
  player: { Frame: PlayerFrame, wide: 0.94, name: "font-black", leading: 1.25, stretch: [1.06, 1.06] },
  battery: { Frame: BatteryFrame, wide: 1, name: "font-black", leading: 1.2, stretch: [1, 1.2] },
  slot: { Frame: SlotFrame, wide: 1.2, alone: 0.98, name: "font-black", leading: 1.2, stretch: [0.95, 1.03] },
};

function ProductSetRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const dress = DRESS[props.frame];
  const photos = [...new Set([p.image_url, ...(p.images ?? []), ...(p.gallery_urls ?? [])].filter((u): u is string => Boolean(u)))];
  return (
    <section data-product-set={props.frame} className={cn("bg-bk-surface text-bk-ink", `set-${props.frame}`)}>
      <style href={`bk-product-set-${props.frame}`} precedence="bk-sections">{`${BUYING_CSS}${ROOM}${dress.css ?? ""}`}</style>
      <div className={cn("lg:mx-auto lg:flex lg:max-w-[92rem] lg:items-start lg:gap-12 lg:px-12 lg:py-6 xl:gap-20", rtl && "lg:flex-row-reverse")}>
        {photos.length > 0 && (
          <div className="set-photo" style={{ "--wide": photos.length > 1 ? dress.wide : (dress.alone ?? dress.wide) } as CSSProperties}>
            <dress.Frame
              productId={p.id}
              name={p.name}
              photos={photos}
              variantPhotos={Object.fromEntries((p.variants ?? []).flatMap((v) => (v.image_url ? [[v.id, v.image_url]] : [])))}
              clip={isBuyable(p) ? p.clip : undefined}
              price={formatPriceParts(p.price, locale).amount}
              locale={locale}
            />
          </div>
        )}
        <div className="mx-auto max-w-[38rem] lg:mx-0 lg:min-w-0 lg:flex-1 lg:pb-14 lg:pt-[min(4rem,6svh)]">
          <Buying product={p} type={dress} props={props} ctx={ctx} />
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_set",
  category: "products",
  name: { en: "Product in its frame", ar: "المنتج بإطار المتجر" },
  description: {
    en: "The product's photos in this look's own frame, with the name, the price, the options and the buy button next to them.",
    ar: "صور المنتج بإطار خاص بهذا الشكل، والاسم والسعر والخيارات وزر الشراء يمّها.",
  },
  thumbnail: "/sections/product_set.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductSetRender,
};

registerSection(definition);
export default definition;
