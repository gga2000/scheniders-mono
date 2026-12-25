// =====================================================================
// Section — product_scene
// =====================================================================
// The top of a product page: the photo as large as the screen allows, and
// everything needed to buy on a sheet that slides up over its foot. On a
// computer the photo fills its half of the window edge to edge and stays
// there while the buying side scrolls (./buying).
// =====================================================================

import { z } from "zod";
import { i18nStringOptional, i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { readsRtl } from "../../helpers/reading";
import { isBuyable } from "../../helpers/stock";
import { cn } from "../../helpers/utils";
import { BUYING_CSS, Buying, type NameType } from "./buying";
import { SceneGallery } from "./product_scene.lazy";

const schema = z.object({
  scene: z.enum(["tea", "thread", "garden", "ride", "camp"]),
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

/** The shape of each scene: its photo on a phone, the sheet's shoulders, the
 *  small photos' corners, how its name is set, and on a computer how the two
 *  sides share the window and how tall the still photo is. A bike is longer
 *  than it is tall, so its photo stays wide there. */
const SCENES: Record<Props["scene"], { photo: string; sheet: string; thumb: string; sides: string; still: string } & NameType> = {
  tea: { ...TALL, sheet: "rounded-t-[2rem]", thumb: "rounded-2xl", name: "font-black", leading: 1.25, stretch: [1, 1] },
  thread: { ...TALL, sheet: "rounded-t-[2rem]", thumb: "rounded-full", name: "font-extrabold", leading: 1.25, stretch: [0.93, 1.2] },
  garden: { ...TALL, sheet: "rounded-t-[2.5rem]", thumb: "rounded-2xl", name: "font-bold", leading: 1.25, stretch: [0.97, 1.17] },
  ride: { photo: "aspect-[4/3.4] max-h-[max(74vw,calc(100svh-17rem))] lg:max-h-none", sheet: "", thumb: "", name: "font-black", leading: 1.45, stretch: [1.16, 1.21], sides: "lg:grid-cols-[1.4fr_1fr]", still: "lg:aspect-[4/3.4] lg:max-h-[100svh]" },
  camp: { ...TALL, sheet: "rounded-t-[1.5rem]", thumb: "rounded-xl", name: "font-black", leading: 1.2, stretch: [0.74, 0.86] },
};

function ProductSceneRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const scene = SCENES[props.scene];
  const photos = [...new Set([p.image_url, ...(p.images ?? []), ...(p.gallery_urls ?? [])].filter((u): u is string => Boolean(u)))];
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
          lift={scene.sheet !== ""}
          clip={isBuyable(p) ? p.clip : undefined}
          locale={locale}
        />
        <div className={cn("relative bg-bk-surface [direction:ltr] lg:rounded-none", scene.sheet, scene.sheet && "-mt-8 lg:mt-0")}>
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
