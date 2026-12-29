// =====================================================================
// Section — water_depth
// =====================================================================
// «How deep do you go?» The shopper pulls a watch down its line, from a wet
// hand at the surface to a diver in the dark. Each depth shows the watches
// that bear it, read off the shop's own products.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { readsRtl } from "../../../helpers/reading";
import { choiceOf, METRE_WORD, pickedOrAll, waterMetres } from "../facts";
import { photosOf } from "../scene";
import { StageStyle, StageTitle } from "../stage";
import { Depth } from "./depth.lazy";

const photo = photosOf("t5_ghatsa");

const SEA = "linear-gradient(#2a8392,#43abae 8%,#1fa9a1 17%,#008f93 25%,#0d7d91 33%,#006b92 42%,#065c8b 50%,#094c7d 58%,#043f6e 67%,#022d55 75%,#012143 83%,#01162f 92%,#00081e)";
const CSS = `
.bk-wd{--weight:800;--ground:#0d7d91;--ink:#fff;--size:clamp(24px,7.4cqw,32px);--size-wide:min(3.2cqw,7cqh);--top:min(26px,3.4cqh);--pick:#fff;--pick-ink:#06323a;--pick-round:18px;--line-side:36px}
.bk-wd-sea{position:absolute;inset:0}
.bk-wd-water{--tall:397.5cqw;position:absolute;left:0;right:0;top:0;height:var(--tall);background:${SEA};transform:translateY(clamp(100cqh - var(--tall),50cqh - var(--deep)*var(--tall),0px))}
.bk-wd-water img{display:block;width:100%;height:100%}
.bk-wd-ltr .bk-wd-water img{scale:-1 1}
.bk-wd .bk-s5-title,.bk-wd-metres,.bk-wd-name{text-shadow:0 1px 14px rgb(0 40 52/.45)}
.bk-wd-metres{margin:0;font-family:var(--bk-font-display);font-weight:800;line-height:1.02;font-size:min(24cqw,14cqh);font-variant-numeric:tabular-nums}
.bk-wd-metres span{font-size:.36em}
.bk-wd-name{margin:0;font-size:clamp(19px,5.6cqw,24px);font-weight:700;line-height:1.5;animation:bk-s5-in .45s cubic-bezier(.2,.8,.2,1)}
.bk-wd-line{position:absolute;z-index:3;top:min(13%,90px);bottom:min(28%,210px);width:0;border-inline-start:3px dashed rgb(255 255 255/.75)}
.bk-wd-line[data-side=left]{left:var(--line-side)}
.bk-wd-line[data-side=right]{right:var(--line-side)}
.bk-wd-mark{position:absolute;left:-1.5px;translate:-50% -50%;width:44px;height:44px;border:0;padding:0;border-radius:50%;background:radial-gradient(circle,rgb(2 40 52/.72) 19px,transparent 20px);color:#fff;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.bk-wd-range{position:absolute;inset:0;width:1px;height:100%;opacity:0;pointer-events:none}
.bk-wd-watch{position:absolute;left:-1.5px;width:58px;translate:-50% -50%;touch-action:none;cursor:grab;filter:drop-shadow(0 8px 10px rgb(0 20 40/.5))}
.bk-wd-watch::before{content:"";position:absolute;inset:-10px -14px}
.bk-wd-watch img{display:block;width:100%;height:auto;rotate:-14deg;transition:scale .2s}
.bk-wd-watch[data-held]{cursor:grabbing}
.bk-wd-watch[data-held] img{scale:1.12}
.bk-wd-range:focus-visible+.bk-wd-watch{outline:3px solid #fff;outline-offset:4px;border-radius:20px}
@media (min-width:760px){
.bk-wd-water{--tall:190cqw}
.bk-wd-ltr .bk-wd-water img{scale:none}
.bk-wd-water img{position:absolute;right:0;top:0;width:47.8cqw;-webkit-mask:linear-gradient(90deg,transparent,#000 22%);mask:linear-gradient(90deg,transparent,#000 22%)}
.bk-wd-metres{font-size:min(12cqw,26cqh)}
.bk-wd-name{font-size:clamp(22px,2.2cqw,34px)}
.bk-wd-line,.bk-wd-line[data-side]{left:50cqw;right:auto;top:14%;bottom:14%}
.bk-wd-watch{width:min(7cqw,84px)}
.bk-wd-mark{font-size:15px}
}
@media (prefers-reduced-motion:reduce){.bk-wd-name{animation:none}}
`;

const DEPTHS = ["hand_wash", "pool", "sea", "diving"] as const;
type WaterDepth = (typeof DEPTHS)[number];

/** The number a watch must bear for each of them. */
const METRES: Record<WaterDepth, number> = { hand_wash: 30, pool: 50, sea: 100, diving: 200 };

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Which watch goes with which depth; read off the products when empty. */
  picks: z.array(z.object({ product_id: z.string(), depth: z.enum(DEPTHS) })).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد تنزل بيها؟", en: "How deep do you go?", ku: "چەند قووڵ دەچیت؟" },
  picks: [],
};

const SLIDER = { ar: "عمق المي", en: "Depth of water", ku: "قووڵایی ئاو" };
const SEE_ALL = { ar: "شوف كل الساعات", en: "See all watches", ku: "هەموو کاتژمێرەکان ببینە" };

/** What makers mean by the number on the back of a watch. */
const NAMES: Record<WaterDepth, { ar: string; en: string; ku: string }> = {
  hand_wash: { ar: "غسل الإيد والمطر", en: "Washing hands and rain", ku: "دەست شوشتن و باران" },
  pool: { ar: "المسبح", en: "The pool", ku: "مەلەوانگە" },
  sea: { ar: "البحر", en: "The sea", ku: "دەریا" },
  diving: { ar: "الغوص", en: "Diving", ku: "نوقمبوون" },
};

/** The watches that bear a depth, the nearest number first. */
function watchesAt(depth: WaterDepth, props: Props, ctx: SectionRenderContext): Product[] {
  if (props.picks.length > 0) {
    return pickedProducts(props.picks.filter((pick) => pick.depth === depth).map((pick) => pick.product_id), ctx);
  }
  return pickedOrAll([], ctx)
    .map((product) => ({ product, bears: waterMetres(product, ctx.runtime.locale) ?? 0 }))
    .filter(({ bears }) => bears >= METRES[depth])
    .sort((a, b) => a.bears - b.bears)
    .map(({ product }) => product);
}

function WaterDepthRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <section className="bk-s5 bk-wd">
      <StageStyle />
      <style href="bk-water-depth" precedence="bk-sections">
        {CSS}
      </style>
      <Depth
        stops={DEPTHS.map((depth) => ({
          metres: METRES[depth],
          name: resolveI18n(NAMES[depth], locale),
          items: watchesAt(depth, props, ctx).slice(0, 2).map((p) => choiceOf(p, locale)),
        }))}
        strip={photo("depth")}
        watch={photo("diver")}
        unit={METRE_WORD[locale]}
        sliderLabel={resolveI18n(SLIDER, locale)}
        seeAll={resolveI18n(SEE_ALL, locale)}
        rtl={readsRtl(locale)}
      >
        <StageTitle text={resolveI18n(props.heading_i18n, locale)} />
      </Depth>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "water_depth",
  category: "content",
  name: { en: "How deep it goes", ar: "شكد تنزل بيها" },
  description: {
    en: "A watch pulled down its line, from the surface to 200 metres, with up to two of your watches that bear each depth. It reads the water resistance written on your products.",
    ar: "ساعة تنسحب بخيطها من وجه المي لحد 200 متر، وكل عمق وياه ساعتين من عندك تتحمله. يقرأ مقاومة الماي المكتوبة على منتجاتك.",
  },
  thumbnail: "/sections/water_depth.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: WaterDepthRender,
  picks: picksFrom("picks", "product_id"),
};

registerSection(definition);
export default definition;
