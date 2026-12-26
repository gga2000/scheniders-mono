// =====================================================================
// Section — sun_glasses
// =====================================================================
// A street at noon, washed out by the sun, and a pair of sunglasses over
// it. Inside the lenses the picture is clear. A finger drags the glasses
// (a mouse leads them), and the dots under them change the lens.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { titleProps } from "../../t4/shell/title";
import { DragHint, HeroStyle, HeroWords, Melt } from "../hero";
import { Scene, ownPhoto, photosOf } from "../scene";
import { Glasses } from "./glasses.lazy";
import { FRAME, LENSES } from "./lens-shape";

const photo = photosOf("t5_lens");

const CSS = `
.bk-sg{--ground:#f7f2e8;--ink:#15130f;--cta:#15130f;--cta-ink:#fff;--title-z:1;--size:min(14.6cqw,10.4cqh);--size-wide:min(6.6cqw,15cqh);--gw:min(94cqw,62cqh);--gh:calc(var(--gw)/${FRAME.toFixed(4)});--gl:calc(50cqw - var(--gw)/2);--gt:min(45cqh,calc(100cqh - var(--foot) - 168px - var(--gh)));--x:0px;--y:0px;--a:0deg}
.bk-sg-wash{position:absolute;inset:0;background:rgb(255 251 242/.8)}
.bk-sg-pair{position:absolute;z-index:3;left:var(--gl);top:var(--gt);width:var(--gw);height:var(--gh);transform:translate3d(var(--x),var(--y),0) rotate(var(--a));will-change:transform;touch-action:none;cursor:grab;user-select:none}
.bk-sg-pair:active{cursor:grabbing}
.bk-sg-lens{position:absolute;inset:0;overflow:hidden;clip-path:${LENSES}}
.bk-sg-view{position:absolute;left:calc(var(--gl)*-1);top:calc(var(--gt)*-1);width:100cqw;height:100cqh;transform-origin:calc(var(--gl) + var(--x) + var(--gw)/2) calc(var(--gt) + var(--y) + var(--gh)/2);transform:translate3d(calc(var(--x)*-1),calc(var(--y)*-1),0) rotate(calc(var(--a)*-1));will-change:transform}
.bk-sg-tint{position:absolute;inset:0;background:linear-gradient(var(--from),var(--to));mix-blend-mode:multiply}
.bk-sg-shine{position:absolute;inset:0;background:linear-gradient(112deg,transparent 8%,rgb(255 255 255/.26) 12%,rgb(255 255 255/.05) 19%,transparent 19.4%,transparent 55%,rgb(255 255 255/.26) 59%,rgb(255 255 255/.05) 66%,transparent 66.4%)}
.bk-sg-frame{position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(10px 16px 10px rgb(40 30 10/.35))}
.bk-sg-hint{position:absolute;z-index:2;left:var(--gl);width:var(--gw);top:calc(var(--gt) + var(--gh) + 2cqh);display:flex;justify-content:center;pointer-events:none}
.bk-sg-dots{position:absolute;z-index:4;left:0;right:0;bottom:calc(var(--foot) + 66px);display:flex;justify-content:center;gap:6px}
.bk-sg-dots button{width:48px;height:48px;padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer}
.bk-sg-dots button::before{content:"";width:34px;height:34px;border-radius:50%;background:var(--dot);box-shadow:0 0 0 3px #fff,0 5px 12px rgb(0 0 0/.24);transition:box-shadow .2s}
.bk-sg-dots button[aria-pressed=true]::before{box-shadow:0 0 0 3px #fff,0 0 0 6px var(--ink)}
@media (min-width:760px){
.bk-sg{--gw:min(46cqw,86cqh);--gl:calc(73cqw - var(--gw)/2);--gt:calc(46cqh - var(--gh)/2)}
.bk-sg-dots{left:calc(73cqw - 200px);right:auto;width:400px;bottom:5cqh}
}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
  /** A photo of the merchant's own to look at through the lenses. */
  image_url: urlString.optional(),
  image_wide_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "الشمس؟ ما تهمّك", en: "Sun? What sun?", ku: "خۆر؟ گرنگ نییە" },
  button_label_i18n: { ar: "اختار نظارتك", en: "Pick your pair", ku: "چاویلکەکەت هەڵبژێرە" },
  button_href: "/products",
};

const HINT = { ar: "اسحب النظارة", en: "Drag the glasses", ku: "چاویلکەکە ڕابکێشە" };
const LENS_COLOUR = { ar: "لون العدسة", en: "Lens colour", ku: "ڕەنگی هاوێنە" };

/** Top and bottom of each lens; the picture is multiplied by them. */
const TINTS = [
  { id: "amber", name: { ar: "عسلي", en: "Amber", ku: "هەنگوینی" }, from: "#e9b058", to: "#fff0cf", dot: "#e08a14" },
  { id: "green", name: { ar: "أخضر", en: "Green", ku: "سەوز" }, from: "#6fb98a", to: "#dcf5e0", dot: "#1c7d4d" },
  { id: "blue", name: { ar: "أزرق", en: "Blue", ku: "شین" }, from: "#7ea6ee", to: "#dfeaff", dot: "#1f56c4" },
  { id: "rose", name: { ar: "وردي", en: "Rose", ku: "پەمەیی" }, from: "#f293a4", to: "#ffe4e6", dot: "#d8435f" },
] as const;

function SunGlassesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const words = {
    heading: resolveI18n(props.heading_i18n, locale),
    cta: resolveI18n(props.button_label_i18n, locale),
    href: props.button_href,
    rtl: readsRtl(locale),
  };
  // Our street comes in two prints, washed out and clear. A photo of the
  // merchant's own is washed out by a veil.
  const own = ownPhoto(props.image_url) || ownPhoto(props.image_wide_url);
  const ownWide = ownPhoto(props.image_wide_url) || own;
  const clear = own ? { tall: own, wide: ownWide } : { tall: photo("clear"), wide: photo("clear-wide") };
  const bleached = own ? clear : { tall: photo("sun"), wide: photo("sun-wide") };
  return (
    <section className="bk-h5 bk-sg" data-sun-glasses="" {...titleProps(words.heading)}>
      <HeroStyle />
      <style href="bk-sun-glasses" precedence="bk-sections">
        {CSS}
      </style>
      <Scene {...bleached} vw={[115, 100]} eager />
      {own ? <div className="bk-sg-wash" /> : <Melt />}
      <HeroWords {...words} />
      <Glasses
        frame={photo("frame")}
        tints={TINTS.map(({ name, ...tint }) => ({ ...tint, label: resolveI18n(name, locale) }))}
        tintsLabel={resolveI18n(LENS_COLOUR, locale)}
        hint={<DragHint>{resolveI18n(HINT, locale)}</DragHint>}
      >
        <Scene {...clear} vw={[115, 100]} eager />
        <HeroWords {...words} ghost />
      </Glasses>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "sun_glasses",
  category: "hero",
  name: { en: "Look through the sunglasses", ar: "شوف من ورا النظارة" },
  description: {
    en: "A sunny scene that turns clear through a pair of sunglasses the shopper drags around. Works with a photo of your own too.",
    ar: "منظر بالشمس يصير واضح من ورا نظارة يسحبها الزبون بإصبعه. تكدر تخلي صورة من عندك.",
  },
  thumbnail: "/sections/sun_glasses.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: SunGlassesRender,
};

registerSection(definition);
export default definition;
