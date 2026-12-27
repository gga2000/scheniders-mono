// =====================================================================
// Section — product_scene
// =====================================================================
// The top of a product page: the photo as large as the screen allows, and
// everything needed to buy on a sheet that slides up over its foot. On a
// computer the photo fills its half of the window edge to edge and stays
// there while the buying side scrolls (./buying).
// =====================================================================

import type { ReactNode } from "react";
import { z } from "zod";
import { i18nStringOptional, i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { readsRtl } from "../../helpers/reading";
import { isBuyable } from "../../helpers/stock";
import { cn } from "../../helpers/utils";
import type { Product } from "../../types";
import { RougeSeam } from "../t9/humra/rouge_seam";
import { EnamelSeam } from "../t9/jidir/enamel_seam";
import { SatinSeam } from "../t9/qardeela/satin_seam";
import { ZipSeam } from "../t9/janta/zip_seam";
import { StrandSeam } from "../t9/khusla/strand_seam";
import { BUYING_CSS, Buying, type NameType } from "./buying";
import { SceneGallery } from "./product_scene.lazy";

const schema = z.object({
  scene: z.enum(["tea", "thread", "garden", "ride", "camp", "dress", "jacket", "bear", "silk", "bale", "rouge", "strand", "enamel", "satin", "zip"]),
  add_label_i18n: i18nStringSchema,
  whatsapp_label_i18n: i18nStringSchema,
  /** One short line under the buttons («تدفع من توصلك»). */
  note_i18n: i18nStringOptional,
  low_stock_threshold: z.number().int().min(0).max(99),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  scene: "tea",
  add_label_i18n: { ar: "أضف إلى السلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
  whatsapp_label_i18n: { ar: "اطلب عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" },
  note_i18n: { ar: "الدفع كاش من يوصلك الطلب", en: "Pay cash when it arrives", ku: "پارەدان لە کاتی گەیاندن" },
  low_stock_threshold: 3,
};

/** A tall photo. On a phone it leaves room for the product's name over the
 *  pinned bar, down to a square; on a computer it is half the window, edge to
 *  edge, from top to bottom. */
const TALL = {
  photo: "aspect-[4/5] max-h-[max(86vw,calc(100svh-17rem))] lg:max-h-none",
  sides: "lg:grid-cols-[1.1fr_1fr]",
  still: "lg:h-[min(100svh,64rem)]",
};

/** Clothes are taller than most things: the same, a little longer. On a short
 *  phone the photo gives up its foot first, so the collar stays in it. */
const WORN = { ...TALL, photo: "aspect-[3/4] max-h-[max(72vw,calc(100svh-18.5rem))] lg:max-h-none max-lg:[&_:is(img,video)]:object-[50%_28%]" };

/** The shape of each scene: its photo on a phone, the sheet's shoulders, the
 *  small photos' corners, how its name is set, and on a computer how the two
 *  sides share the window and how tall the still photo is. A bike is longer
 *  than it is tall, so its photo stays wide there.
 *  `foot` keeps the small photos on a phone clear of a seam over the photo. */
const SCENES: Record<Props["scene"], { photo: string; sheet: string; thumb: string; sides: string; still: string; foot?: string } & NameType> = {
  tea: { ...TALL, sheet: "rounded-t-[2rem]", thumb: "rounded-2xl", name: "font-black", leading: 1.25, stretch: [1, 1] },
  thread: { ...TALL, sheet: "rounded-t-[2rem]", thumb: "rounded-full", name: "font-extrabold", leading: 1.25, stretch: [0.93, 1.2] },
  garden: { ...TALL, sheet: "rounded-t-[2.5rem]", thumb: "rounded-2xl", name: "font-bold", leading: 1.25, stretch: [0.97, 1.17] },
  ride: { photo: "aspect-[4/3.4] max-h-[max(74vw,calc(100svh-17rem))] lg:max-h-none", sheet: "", thumb: "", name: "font-black", leading: 1.45, stretch: [1.16, 1.21], sides: "lg:grid-cols-[1.4fr_1fr]", still: "lg:aspect-[4/3.4] lg:max-h-[100svh]" },
  camp: { ...TALL, sheet: "rounded-t-[1.5rem]", thumb: "rounded-xl", name: "font-black", leading: 1.2, stretch: [0.74, 0.86] },
  // Clothes: the photo is as tall as the piece. Each look cuts the sheet's
  // top edge its own way, in its skin.
  dress: { ...WORN, sheet: "pt-1", thumb: "rounded-lg", name: "font-extrabold", leading: 1.32, stretch: [0.94, 1.02] },
  jacket: { ...WORN, sheet: "", thumb: "", name: "font-black", leading: 1.3, stretch: [0.98, 1.18] },
  bear: { ...WORN, sheet: "rounded-t-[2.5rem]", thumb: "rounded-2xl", name: "font-black", leading: 1.3, stretch: [1, 1.08] },
  silk: { ...WORN, sheet: "pt-1", thumb: "rounded-full", name: "font-bold", leading: 1.5, stretch: [1.33, 1.29] },
  bale: { ...WORN, sheet: "", thumb: "", name: "font-normal", leading: 1.22, stretch: [0.77, 0.91] },
  rouge: { ...TALL, sheet: "rounded-t-[2rem]", thumb: "rounded-2xl", name: "font-bold", leading: 1.4, stretch: [1.38, 1.32] },
  strand: { ...TALL, sheet: "", thumb: "rounded-full", name: "font-black", leading: 1.3, stretch: [0.95, 1.05] },
  enamel: { ...TALL, sheet: "rounded-t-[2rem]", thumb: "rounded-full", name: "font-extrabold", leading: 1.3, stretch: [1.04, 1.04] },
  satin: { ...TALL, sheet: "", thumb: "rounded-lg", name: "font-black", leading: 1.25, stretch: [0.98, 1.02], foot: "bottom-[6.4rem]" },
  zip: { ...TALL, sheet: "", thumb: "rounded-xl", name: "font-extrabold", leading: 1.3, stretch: [1.03, 1.11], foot: "bottom-14" },
};

/** What lies over the edge between the photo and the sheet. It is placed on a
 *  line: along the sheet's top on a phone, down its side on a computer. */
const SEAMS: Partial<Record<Props["scene"], (props: { product: Product; rtl: boolean }) => ReactNode>> = {
  rouge: RougeSeam,
  strand: StrandSeam,
  enamel: EnamelSeam,
  satin: SatinSeam,
  zip: ZipSeam,
};

function ProductSceneRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const scene = SCENES[props.scene];
  const photos = [...new Set([p.image_url, ...(p.images ?? []), ...(p.gallery_urls ?? [])].filter((u): u is string => Boolean(u)))];
  const Seam = SEAMS[props.scene];
  return (
    <section data-product-scene={props.scene} className="bg-bk-surface text-bk-ink">
      <style href="bk-product-scene" precedence="bk-sections">{BUYING_CSS}</style>
      <div className={cn("lg:grid", scene.sides, rtl && "lg:[direction:rtl]")}>
        <SceneGallery
          productId={p.id}
          name={p.name}
          photos={photos}
          variantPhotos={Object.fromEntries((p.variants ?? []).flatMap((v) => (v.image_url ? [[v.id, v.image_url]] : [])))}
          photoClassName={scene.photo}
          stillClassName={scene.still}
          thumbClassName={scene.thumb}
          footClassName={scene.foot ?? (scene.sheet ? "bottom-12" : "bottom-4")}
          clip={isBuyable(p) ? p.clip : undefined}
          locale={locale}
        />
        <div data-scene-sheet="" className={cn("relative bg-bk-surface [direction:ltr] lg:rounded-none", scene.sheet, scene.sheet && "-mt-8 lg:mt-0")}>
          {Seam && (
            <div aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 top-0 lg:bottom-0 lg:w-0", rtl ? "lg:left-auto" : "lg:right-auto")}>
              <Seam product={p} rtl={rtl} />
            </div>
          )}
          <div className="mx-auto max-w-[38rem] lg:px-10 lg:py-20">
            <Buying product={p} type={scene} props={props} ctx={ctx} />
          </div>
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_scene",
  category: "products",
  name: { en: "Product scene", ar: "مشهد المنتج" },
  description: {
    en: "The photo as large as the screen allows, with the name, the price, the options and the buy button on a sheet over its foot. On a computer the photo fills half the window.",
    ar: "الصورة بأكبر حجم، والاسم والسعر والخيارات وزر الشراء على ورقة فوك آخرها. على الكمبيوتر الصورة تاخذ نص الشاشة.",
  },
  thumbnail: "/sections/product_scene.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductSceneRender,
};

registerSection(definition);
export default definition;
