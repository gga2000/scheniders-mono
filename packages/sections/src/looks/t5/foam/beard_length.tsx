// =====================================================================
// Section — beard_length
// =====================================================================
// Slide, and his beard grows from a clean chin to the curls of an Assyrian
// king. Each length brings the two products of the shop that go with it.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { readsRtl } from "../../../helpers/reading";
import { choiceOf, isCalled, pickedOrAll } from "../facts";
import { Art, photosOf } from "../scene";
import { StageStyle } from "../stage";
import { Beard } from "./beard.lazy";

const photo = photosOf("t5_foam");

const CSS = `
.bk-bl{word-spacing:.08em;--ground:#04324f;--ink:#fff;--size:clamp(26px,8.2cqw,36px);--size-wide:min(3.4cqw,7.6cqh);--pick:#fff;--pick-ink:#04324f;--pick-round:18px}
.bk-bl-scene{--h:max(114cqh,177.78cqw);position:absolute;left:50%;top:calc((100cqh - var(--h))*.8);height:var(--h);aspect-ratio:1000/1781;translate:-50% 0}
.bk-bl-scene>picture>img,.bk-bl-king img{position:absolute;inset:0;width:100%;height:100%;display:block}
.bk-bl-chin{position:absolute;left:24.48%;top:50.48%;width:47.98%;height:25%}
.bk-bl-chin>div{position:absolute;inset:0;transition:opacity .35s}
.bk-bl-chin img{width:100%;height:100%;display:block}
.bk-bl-king{position:absolute;inset:0;transition:opacity .45s}
.bk-bl-scene[data-held] div{transition:none}
.bk-bl-name{margin:0;font-family:var(--bk-font-display);font-weight:900;font-size:min(34cqw,17cqh);line-height:1.12;animation:bk-s5-in .4s cubic-bezier(.2,.8,.2,1)}
.bk-bl-all{display:inline-flex;align-items:center;min-height:52px;padding:6px 26px;border-radius:26px;background:#fff;color:#04324f;font-size:16px;font-weight:700}
.bk-bl .bk-s5-range{height:56px;border-radius:28px;background:radial-gradient(circle,#04324f 3.5px,transparent 4px) 28px 50%/calc((100% - 56px)/4) 100% #fff;background-position:calc(-16.6667% + 37.333px) 50%}
.bk-bl .bk-s5-range::-webkit-slider-runnable-track{height:56px}
.bk-bl .bk-s5-range::-webkit-slider-thumb{-webkit-appearance:none;width:56px;height:56px;border-radius:50%;background:#04324f;border:5px solid #fff;box-shadow:0 4px 14px rgb(0 20 36/.45)}
.bk-bl .bk-s5-range::-moz-range-thumb{box-sizing:border-box;width:56px;height:56px;border-radius:50%;background:#04324f;border:5px solid #fff;box-shadow:0 4px 14px rgb(0 20 36/.45)}
@media (min-width:760px){
.bk-bl-scene{--h:max(134cqh,56.13cqw*1.34);left:auto;right:-9cqw;top:calc((100cqh - var(--h))*.62);aspect-ratio:2400/1347;translate:none}
.bk-bl-chin{left:58.48%;top:50%;width:18.02%;height:27.47%}
.bk-bl-name{font-size:min(15cqw,34cqh)}
}
@media (prefers-reduced-motion:reduce){.bk-bl-name{animation:none}.bk-bl-scene div{transition:none}}
`;

const LENGTHS = ["zero", "day", "week", "month", "king"] as const;
type Length = (typeof LENGTHS)[number];

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Which product goes with which length; found by name when empty. */
  picks: z.array(z.object({ product_id: z.string(), length: z.enum(LENGTHS) })).max(10),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد طول لحيتك؟", en: "How long is your beard?", ku: "ڕیشت چەند درێژە؟" },
  picks: [],
};

const SLIDER = { ar: "طول اللحية", en: "Beard length", ku: "درێژی ڕیش" };
const SEE_ALL = { ar: "شوف الكل", en: "See everything", ku: "هەمووی ببینە" };

const NAMES: Record<Length, { ar: string; en: string; ku: string }> = {
  zero: { ar: "صفر", en: "Zero", ku: "سفر" },
  day: { ar: "يوم", en: "A day", ku: "ڕۆژێک" },
  week: { ar: "أسبوع", en: "A week", ku: "هەفتەیەک" },
  month: { ar: "شهر", en: "A month", ku: "مانگێک" },
  king: { ar: "ملك", en: "A king", ku: "پاشا" },
};

/** What a shop calls the things each length needs, the first word first. */
const NEEDS: Record<Length, readonly RegExp[]> = {
  zero: [/موس|شفر|razor|blade|گوێزان/i, /صابون|رغو|كريم حلاقة|soap|foam|کەف|سابوون/i],
  day: [/مكين|ماكين|trimmer|clipper|مەکینە/i, /فرشة|فرشاة|brush|فڵچە/i],
  week: [/مكين|ماكين|trimmer|clipper|مەکینە/i, /مشط|مقص|comb|scissor|شانە/i],
  month: [/زيت|\boil\b|زەیت|ڕۆن/i, /مشط|مقص|comb|scissor|شانە/i],
  king: [/زيت|\boil\b|زەیت|ڕۆن/i, /بلسم|واكس|شمع|balm|wax|واکس/i],
};

function goesWith(length: Length, props: Props, ctx: SectionRenderContext): Product[] {
  if (props.picks.length > 0) {
    const ids = props.picks.filter((pick) => pick.length === length).map((pick) => pick.product_id);
    return ctx.products.filter((p) => ids.includes(p.id));
  }
  const shelf = pickedOrAll([], ctx);
  const found = NEEDS[length].map((called) => shelf.find((p) => isCalled(p, called)));
  return [...new Set(found)].filter((p): p is Product => p !== undefined);
}

function BeardLengthRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <section className="bk-s5 bk-bl">
      <StageStyle />
      <style href="bk-beard-length" precedence="bk-sections">
        {CSS}
      </style>
      <Beard
        stops={LENGTHS.map((id) => ({
          id,
          name: resolveI18n(NAMES[id], locale),
          items: goesWith(id, props, ctx).slice(0, 2).map((p) => choiceOf(p, locale)),
        }))}
        beards={[1, 2, 3].map((n) => ({ tall: photo(`beard-${n}`), wide: photo(`beard-${n}-wide`) }))}
        king={photo("king")}
        kingWide={photo("king-wide")}
        sliderLabel={resolveI18n(SLIDER, locale)}
        seeAll={resolveI18n(SEE_ALL, locale)}
        rtl={readsRtl(locale)}
        photo={<Art tall={photo("face")} wide={photo("face-wide")} vw={[125, 134]} />}
      >
        <h2 className="bk-s5-title" data-i18n-field="heading_i18n">
          {resolveI18n(props.heading_i18n, locale)}
        </h2>
      </Beard>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "beard_length",
  category: "content",
  name: { en: "How long is your beard", ar: "طول اللحية" },
  description: {
    en: "A slider that grows his beard from zero to an Assyrian king, with up to two of your products at each length.",
    ar: "شريط يطوّل لحيته من الصفر لحد ملك آشوري، وكل طول وياه منتجين من عندك.",
  },
  thumbnail: "/sections/beard_length.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: BeardLengthRender,
};

registerSection(definition);
export default definition;
