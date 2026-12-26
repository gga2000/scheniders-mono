// =====================================================================
// Section — stroke_pet
// =====================================================================
// A cat on a violet blanket that likes to be stroked. Under the finger it
// shuts its eyes and leans, and its purr grows in big letters behind it.
// Scrolling up and down still scrolls the page.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { titleProps } from "../../t4/shell/title";
import { DragHint, HeroStyle, HeroWords, Melt, OwnPhotoHero } from "../hero";
import { Art, ownPhoto, photosOf } from "../scene";
import { Pet } from "./pet.lazy";

const photo = photosOf("t5_paw");

const CSS = `
.bk-sp{--ground:#4e2aa8;--ink:#fff;--cta:#ff8a1f;--cta-ink:#2a0f5c;--hint:#2a0f5ccc;--size:min(17cqw,12cqh);--size-wide:min(7.4cqw,17cqh);--line:1.24}
.bk-sp-scene{--h:max(100cqh,177.78cqw);--cut:calc((var(--h) - 100cqh)*.34);position:absolute;left:50%;top:calc(var(--cut)*-1);height:var(--h);aspect-ratio:9/16;translate:-50% 0}
.bk-sp-scene img{position:absolute;display:block}
.bk-sp-base{inset:0;width:100%;height:100%;object-fit:cover}
.bk-sp-pet{position:absolute;inset:0;--joy:0;--lean:0}
.bk-sp-purr{position:absolute;left:-20%;right:-20%;top:35.5%;text-align:center;font-family:var(--bk-font-display);font-weight:800;font-size:calc(var(--h)*.18);line-height:1;color:#9a72f2;white-space:nowrap;opacity:calc(var(--joy)*2.4);transform:translateY(calc((1 - var(--joy))*22%)) scale(calc(.72 + var(--joy)*.28))}
.bk-sp-body{position:absolute;inset:0;transform-origin:52% 90%;transform:rotate(calc(var(--lean)*1.5deg)) scale(1,calc(1 - var(--joy)*.012))}
.bk-sp-cut{left:16.99%;top:45.47%;width:72.98%}
.bk-sp-eyes{left:36.39%;top:49.49%;width:29.69%;opacity:0;transition:opacity .16s}
.bk-sp-pet[data-happy] .bk-sp-eyes,.bk-sp-pet[data-blink] .bk-sp-eyes{opacity:1}
.bk-sp-hand{position:absolute;left:14%;top:42%;width:76%;height:52%;padding:0;border:0;background:none;touch-action:pan-y;cursor:grab;border-radius:50% 50% 30% 30%}
.bk-sp .bk-h5-hint svg{animation:bk-sp-sway 1.5s ease-in-out infinite}
@keyframes bk-sp-sway{0%,100%{transform:translateX(-4px)}50%{transform:translateX(4px)}}
@media (min-width:760px){
.bk-sp-scene{--h:max(120cqh,56.25cqw*1.2);--cut:calc(var(--h) - 100cqh);left:auto;right:-7cqw;top:auto;bottom:0;aspect-ratio:16/9;translate:none}
.bk-sp-purr{left:33.4%;right:auto;width:80%;top:36%;font-size:calc(var(--h)*.18)}
.bk-sp-body{transform-origin:73% 90%}
.bk-sp-cut{left:59.978%;top:42.969%;width:27.01%}
.bk-sp-eyes{left:66.996%;top:46.289%;width:11.586%}
.bk-sp-hand{left:59%;top:40%;width:29%;height:54%}
}
@media (prefers-reduced-motion:reduce){.bk-sp .bk-h5-hint svg{animation:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
  /** A photo of the merchant's own instead of the cat. */
  image_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يستاهل الدلال", en: "Worth spoiling", ku: "شایانی نازە" },
  button_label_i18n: { ar: "دلّله", en: "Spoil him", ku: "نازی بدە" },
  button_href: "/products",
};

const HINT = { ar: "مسّد عليه", en: "Stroke him", ku: "دەستی پێدا بهێنە" };
const STROKE = { ar: "مسّد على البزون", en: "Stroke the cat", ku: "دەست بەسەر پشیلەکەدا بهێنە" };
/** Its last letter grows with the stroking. */
const PURR = { ar: "خر", en: "pur", ku: "خڕ" };

function StrokePetRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const words = {
    heading: resolveI18n(props.heading_i18n, locale),
    cta: resolveI18n(props.button_label_i18n, locale),
    href: props.button_href,
    rtl,
  };
  const style = (
    <style href="bk-stroke-pet" precedence="bk-sections">
      {CSS}
    </style>
  );
  const own = ownPhoto(props.image_url);
  if (own) {
    return (
      <>
        {style}
        <OwnPhotoHero {...words} image={own} className="bk-sp" />
      </>
    );
  }
  return (
    <section className="bk-h5 bk-sp" {...titleProps(words.heading)}>
      <HeroStyle />
      {style}
      <div className="bk-sp-scene">
        <Art className="bk-sp-base" tall={photo("cat")} wide={photo("cat-wide")} vw={[115, 120]} eager />
        <Melt />
        <Pet purr={resolveI18n(PURR, locale)} label={resolveI18n(STROKE, locale)} rtl={rtl}>
          <div className="bk-sp-body">
            <Art className="bk-sp-cut" tall={photo("cat-cut")} wide={photo("cat-cut-wide")} vw={[84, 33]} eager />
            <Art className="bk-sp-eyes" tall={photo("cat-eyes")} wide={photo("cat-eyes-wide")} vw={[35, 14]} />
          </div>
        </Pet>
      </div>
      <HeroWords {...words}>
        <DragHint>{resolveI18n(HINT, locale)}</DragHint>
      </HeroWords>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "stroke_pet",
  category: "hero",
  name: { en: "Stroke the cat", ar: "مسّد على البزون" },
  description: {
    en: "A big cat that shuts its eyes and purrs when the shopper strokes it. Put a photo of your own to use that instead.",
    ar: "بزون كبير يغمّض ويخرخر من الزبون يمسّد عليه. إذا تحط صورة من عندك تطلع بداله.",
  },
  thumbnail: "/sections/stroke_pet.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: StrokePetRender,
};

registerSection(definition);
export default definition;
