// =====================================================================
// Section — wrist_ring
// =====================================================================
// A watch on a wrist, drawn to scale. The shopper picks one of the shop's
// case sizes and slides to the width of their own wrist; the watch grows or
// shrinks on the arm and one word says how it sits. On a product's page it
// shows that watch alone. Sizes come from what the merchant wrote on each
// product; a shop that wrote none gets the common ones.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { readsRtl } from "../../../helpers/reading";
import { caseWidth, choiceOf, pickedOrAll } from "../facts";
import { Art, ownPhoto, photosOf } from "../scene";
import { StageStyle, StageTitle } from "../stage";
import type { WristWatch } from "./wrist.client";
import { Wrist } from "./wrist.lazy";

const photo = photosOf("t5_dial");

const CSS = `
.bk-wr{--ground:#e9dcc3;--ink:#0b3527;--x:50cqw;--y:calc(50cqh - 26px);--d:clamp(112px,33.6cqw,150px);--w:calc(var(--d)/.0994)}
.bk-wr-arm{position:absolute;max-width:none;width:var(--w);aspect-ratio:4/3;left:calc(var(--x) - var(--w)*.6517);top:calc(var(--y) - var(--w)*.3824)}
.bk-wr-on{position:absolute;left:var(--x);top:var(--y);width:0;height:0}
.bk-wr-strap{position:absolute;width:calc(var(--d)*.39);height:calc(var(--d)*1.482);left:calc(var(--d)*-.18);top:calc(var(--d)*-.766);background:center/100% auto;border-radius:7px/5px;box-shadow:10px 12px 10px rgb(60 30 5/.38);transform:scaleX(var(--k));transition:transform .5s cubic-bezier(.3,1.5,.5,1)}
.bk-wr-strap::after{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(#000b,#0000 20%,#0000 80%,#000c)}
.bk-wr-head{position:absolute;width:calc(var(--d)*1.097);left:calc(var(--d)*-.5153);top:calc(var(--d)*-.6147);transform-origin:46.97% 50.07%;transform:scale(var(--k));transition:transform .5s cubic-bezier(.3,1.5,.5,1);filter:drop-shadow(8px 11px 6px rgb(50 25 5/.5))}
.bk-wr-head img{width:100%;height:auto;display:block}
.bk-wr-head svg{position:absolute;width:73.7%;left:10.12%;top:50.07%;translate:0 -50%;overflow:visible}
.bk-wr-panel{pointer-events:auto;background:#0b3527;color:#f3efe2;border-radius:22px;padding:16px 16px 10px;display:grid;gap:14px}
.bk-wr-line{display:flex;justify-content:space-between;align-items:center;gap:12px}
.bk-wr-line strong{font-family:var(--bk-font-display);font-size:min(27px,6.9cqw);line-height:1.3;font-weight:800;animation:bk-s5-in .4s cubic-bezier(.2,.8,.2,1)}
.bk-wr-line a{display:flex;align-items:center;gap:10px;min-width:0;min-height:44px;font-size:14px;line-height:1.45}
.bk-wr-line a img{flex:none;width:44px;height:52px;object-fit:cover;border-radius:6px}
.bk-wr-line a span{min-width:0}
.bk-wr-line b{display:block;font-weight:700;white-space:nowrap}
.bk-wr-line small{font-size:18px;font-weight:700}
.bk-wr-sizes{display:flex;gap:8px;justify-content:space-between}
.bk-wr-sizes button{flex:0 1 52px;aspect-ratio:1;border-radius:50%;border:1.5px solid rgb(243 239 226/.4);background:none;color:inherit;font:inherit;font-size:16px;font-weight:700;padding:0;cursor:pointer;transition:background .25s,color .25s}
.bk-wr-sizes button[aria-pressed=true]{background:#f3efe2;color:#0b3527;border-color:#f3efe2}
.bk-wr-tape span{display:block;font-size:14px}
.bk-wr-tape b{font-variant-numeric:tabular-nums;display:inline-block;min-width:1.9em;text-align:center;font-weight:800;font-size:17px}
.bk-wr-tape input{background:repeating-linear-gradient(90deg,rgb(243 239 226/.55) 0 1.5px,transparent 1.5px calc((100% - 5px)/32)) 2px 100%/100% 11px no-repeat,repeating-linear-gradient(90deg,#f3efe2 0 2px,transparent 2px calc((100% - 5px)/8)) 2px 100%/100% 21px no-repeat}
.bk-wr-tape input::-webkit-slider-runnable-track{height:44px}
.bk-wr-tape input::-webkit-slider-thumb{-webkit-appearance:none;width:5px;height:44px;border-radius:3px;background:#f3efe2;box-shadow:0 0 0 7px #0b3527}
.bk-wr-tape input::-moz-range-thumb{width:5px;height:44px;border:0;border-radius:3px;background:#f3efe2;box-shadow:0 0 0 7px #0b3527}
.bk-wr-note{margin:-4px 0 4px;font-size:12.5px;line-height:1.5;opacity:.8}
@media (min-width:760px){
.bk-wr{--x:73cqw;--y:59cqh;--d:max(27cqh,11.2cqw)}
.bk-wr .bk-s5-ui{inset:8cqh auto 7cqh 5cqw;justify-content:space-between}
.bk-wr-panel{width:min(430px,100%);padding:20px 22px 14px}
}
@media (min-width:760px) and (max-width:1023px){
.bk-wr-panel{padding:16px 16px 10px}
.bk-wr-line strong{font-size:23px}
}
@media (prefers-reduced-motion:reduce){.bk-wr-strap,.bk-wr-head{transition:none}.bk-wr-line strong{animation:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Watches to try on; every watch with a written size when empty. */
  product_ids: z.array(z.string()).max(12),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شلون تطلع على إيدك؟", en: "How will it look on you?", ku: "لەسەر دەستت چۆن دەبێت؟" },
  product_ids: [],
};

const WORDS = {
  small: { ar: "ناعمة", en: "Delicate", ku: "ناسک" },
  right: { ar: "مضبوطة", en: "Just right", ku: "ڕێک" },
  big: { ar: "بارزة", en: "Bold", ku: "دیار" },
  sizes: { ar: "حجم الساعة", en: "Watch size", ku: "قەبارەی کاتژمێر" },
  wrist: { ar: "محيط إيدك", en: "Your wrist", ku: "دەوری دەستت" },
  cm: { ar: "سم", en: "cm", ku: "سم" },
  mm: { ar: "ملم", en: "mm", ku: "ملم" },
  all: { ar: "كل الساعات", en: "All the watches", ku: "هەموو کاتژمێرەکان" },
  note: { ar: "الحجم حقيقي، والشكل للتوضيح.", en: "The size is real, the watch is an example.", ku: "قەبارەکە ڕاستەقینەیە، شێوەکە نموونەیە." },
} as const;

const MOST_SIZES = 6;
const COMMON_SIZES = [32, 36, 40, 42, 44];

/** One watch for each size, small to large. */
function sizesOf(props: Props, ctx: SectionRenderContext, locale: LocaleCode): WristWatch[] {
  if (ctx.product) {
    const mm = caseWidth(ctx.product, locale);
    return mm ? [{ id: ctx.product.id, mm }] : [];
  }
  const bySize = new Map<number, WristWatch>();
  for (const p of pickedOrAll(props.product_ids, ctx)) {
    const mm = caseWidth(p, locale);
    if (mm && !bySize.has(mm)) bySize.set(mm, { ...choiceOf(p, locale), mm });
  }
  if (bySize.size === 0) {
    return COMMON_SIZES.map((mm) => ({ id: String(mm), mm, href: "/products", title: resolveI18n(WORDS.all, locale) }));
  }
  return [...bySize.values()].slice(0, MOST_SIZES).sort((a, b) => a.mm - b.mm);
}

function WristRingRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const watches = sizesOf(props, ctx, locale);
  if (watches.length === 0) return null;
  const say = (word: keyof typeof WORDS) => resolveI18n(WORDS[word], locale);
  // Our watch stands in for the merchant's own: the panel says so.
  const standIn = ctx.product ? ownPhoto(ctx.product.image_url ?? "") !== "" : watches.some((w) => ownPhoto(w.image ?? "") !== "");
  return (
    <section className="bk-s5 bk-wr">
      <StageStyle />
      <style href="bk-wrist-ring" precedence="bk-sections">
        {CSS}
      </style>
      <Wrist
        watches={watches}
        small={say("small")}
        right={say("right")}
        big={say("big")}
        sizesLabel={say("sizes")}
        wristLabel={say("wrist")}
        cm={say("cm")}
        mm={say("mm")}
        note={standIn ? say("note") : ""}
        art={{ head: photo("head"), strap: photo("strap") }}
        rtl={readsRtl(locale)}
        arm={<Art className="bk-wr-arm" tall={photo("arm")} wide={photo("arm-wide")} vw={[340, 115]} />}
      >
        <StageTitle text={resolveI18n(props.heading_i18n, locale)} />
      </Wrist>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "wrist_ring",
  category: "content",
  name: { en: "Watch on your wrist", ar: "الساعة على إيدك" },
  description: {
    en: "The shopper sets the width of their wrist and sees each of your watch sizes on it, drawn to scale. It reads the case size you wrote on the product.",
    ar: "الزبون يحدد محيط إيده ويشوف كل حجم من ساعاتك عليها بمقاسه الحقيقي. ياخذ قطر العلبة من اللي كاتبه بالمنتج.",
  },
  thumbnail: "/sections/wrist_ring.svg",
  valid_on: ["home", "product", "category"],
  schema,
  defaultProps,
  render: WristRingRender,
  needsProductAttributes: true,
  picks: picksFrom("product_ids"),
};

registerSection(definition);
export default definition;
