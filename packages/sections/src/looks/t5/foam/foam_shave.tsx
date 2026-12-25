// =====================================================================
// Section — foam_shave
// =====================================================================
// A man with foam on his face and a razor that follows the finger. Where
// the razor passes the skin comes out clean, and when the foam is gone the
// title says what every barber in Iraq says: «نعيماً».
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { titleProps } from "../../t4/shell/title";
import { HeroStyle, Melt, OwnPhotoHero } from "../hero";
import { Art, ownPhoto, photosOf } from "../scene";
import { Shave } from "./shave.lazy";

const photo = photosOf("t5_foam");

const CSS = `
.bk-fs{--weight:900;--ground:#04324f;--ink:#fff;--cta:#fff;--cta-ink:#04324f;--hint:#04263ce0;--size:min(27cqw,13.2cqh);--size-wide:min(10.5cqw,25cqh);--line:.96}
.bk-fs{word-spacing:.08em}
.bk-fs[data-one-line]{--size:min(27cqw,17cqh)}
.bk-fs .bk-h5-title{padding-bottom:.08em}
.bk-fs-scene{--h:max(100cqh,177.78cqw);--cut:calc((var(--h) - 100cqh)*.62);position:absolute;left:50%;top:calc(var(--cut)*-1);height:var(--h);aspect-ratio:9/16;translate:-50% 0}
.bk-fs-base{position:absolute;inset:0;width:100%;height:100%;display:block}
.bk-fs-foam{position:absolute;left:24.48%;top:50.48%;width:47.98%;height:25%}
.bk-fs-foam img{width:100%;height:100%;display:block}
.bk-fs-foam[data-drawn] img{opacity:0}
canvas.bk-fs-foam{pointer-events:none;filter:drop-shadow(1px 2px 1.5px rgb(30 14 6/.5));transition:opacity .5s}
.bk-fs-scene[data-done] canvas{opacity:0}
.bk-fs-face{padding:0;border:0;background:none;cursor:none;border-radius:30% 30% 46% 46%}
.bk-fs-razor{position:absolute;z-index:3;left:0;top:0;width:22%;aspect-ratio:1263/2469;transform-origin:50% 12%;touch-action:none;cursor:grab;will-change:transform;transition:opacity .4s}
.bk-fs-razor::before{content:"";position:absolute;inset:-8px -14px}
.bk-fs-razor img{position:relative;width:100%;display:block;filter:drop-shadow(10px 14px 7px rgb(0 12 24/.55))}
.bk-fs-scene[data-done] .bk-fs-razor{opacity:0;pointer-events:none}
.bk-fs-say{display:grid}
.bk-fs-say>span{grid-area:1/1;transition:opacity .35s,transform .5s cubic-bezier(.2,.7,.2,1)}
.bk-fs-say>span:last-child,.bk-fs-say[data-done]>span:first-child{opacity:0;transform:translateY(.16em)}
.bk-fs-say[data-done]>span:last-child{opacity:1;transform:none}
.bk-fs-say>[aria-hidden=true]{pointer-events:none}
.bk-fs-again{pointer-events:auto;flex:none;width:56px;height:56px;border:0;border-radius:50%;padding:0;background:#fff;color:#04324f;display:grid;place-items:center;cursor:pointer}
.bk-fs-again svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round}
@media (max-width:759px){.bk-fs .bk-h5-hint{justify-self:left}}
@media (min-width:760px){
.bk-fs-scene{--h:max(134cqh,56.25cqw*1.34);--cut:calc((var(--h) - 100cqh)*.62);left:auto;right:-9cqw;aspect-ratio:16/9;translate:none}
.bk-fs-foam{left:58.48%;top:50%;width:18.02%;height:27.47%}
.bk-fs-razor{width:8.3%}
}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Takes the place of the title when he is shaved. */
  done_heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
  /** A photo of the merchant's own instead of the shave. */
  image_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "احلق له", en: "Give him a shave", ku: "ڕیشی بتاشە" },
  done_heading_i18n: { ar: "نعيماً", en: "Smooth", ku: "پیرۆزت بێ" },
  button_label_i18n: { ar: "عدّة الحلاقة", en: "Shaving kit", ku: "کەرەستەی تاشین" },
  button_href: "/products",
};

const WORDS = {
  hint: { ar: "اسحب الموس", en: "Drag the razor", ku: "گوێزانەکە ڕابکێشە" },
  face: { ar: "احلق من هنا", en: "Shave here", ku: "لێرە بتاشە" },
  again: { ar: "رجّع الرغوة", en: "Foam him again", ku: "دووبارە کەفی لێ بدە" },
} as const;

function FoamShaveRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const words = {
    heading: resolveI18n(props.heading_i18n, locale),
    cta: resolveI18n(props.button_label_i18n, locale),
    href: props.button_href,
    rtl: readsRtl(locale),
  };
  const style = (
    <style href="bk-foam-shave" precedence="bk-sections">
      {CSS}
    </style>
  );
  const own = ownPhoto(props.image_url);
  if (own) {
    return (
      <>
        {style}
        <OwnPhotoHero {...words} image={own} className="bk-fs" />
      </>
    );
  }
  return (
    <section className="bk-h5 bk-fs" data-one-line={words.heading.length < 9 || undefined} {...titleProps(words.heading)}>
      <HeroStyle />
      {style}
      <Shave
        {...words}
        doneHeading={resolveI18n(props.done_heading_i18n, locale) || words.heading}
        hint={resolveI18n(WORDS.hint, locale)}
        faceLabel={resolveI18n(WORDS.face, locale)}
        againLabel={resolveI18n(WORDS.again, locale)}
        razor={photo("razor")}
        face={
          <>
            <Art className="bk-fs-base" tall={photo("face")} wide={photo("face-wide")} vw={[115, 134]} eager />
            <Melt />
          </>
        }
        foam={<Art tall={photo("foam")} wide={photo("foam-wide")} vw={[56, 25]} eager />}
      />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "foam_shave",
  category: "hero",
  name: { en: "Give him a shave", ar: "احلق له" },
  description: {
    en: "A face full of foam that the shopper shaves with a finger. When it is clean the second title appears. Put a photo of your own to use that instead.",
    ar: "وجه كله رغوة والزبون يحلقه بإصبعه، ومن يخلص يطلع العنوان الثاني. إذا تحط صورة من عندك تطلع بداله.",
  },
  thumbnail: "/sections/foam_shave.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: FoamShaveRender,
};

registerSection(definition);
export default definition;
