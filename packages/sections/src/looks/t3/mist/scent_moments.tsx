// =====================================================================
// Section — scent_moments
// =====================================================================
// The product page looks into the bottle: the screen becomes its glass,
// the perfume fills it to the brim, and the notes float inside as drops.
// What is smelled first floats near the surface and what stays rests at
// the bottom, so the picture says what "top, heart and base" means.
//
// The notes are the merchant's own words. A note without a photo of its
// material floats as a clear drop. A perfume without a notes list shows
// the materials its name and description mention, and with fewer than two
// of those the section draws nothing.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import type { Product } from "../../../types";
import { FillPhoto, ScenePhoto, say } from "../shared";
import { CLEAR_DROP, dropFor, dropsOf, noteGroups } from "./drops";

const PHOTOS = "/example-products/looks/t3_mist";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** What the first, the middle and the last notes are called. */
  first_label_i18n: i18nStringSchema,
  middle_label_i18n: i18nStringSchema,
  last_label_i18n: i18nStringSchema,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو بيه؟", en: "What's inside?", ku: "چی تێدایە؟" },
  first_label_i18n: { ar: "أول بخّة", en: "First spray", ku: "یەکەم پرژاندن" },
  middle_label_i18n: { ar: "بعد شوية", en: "A little later", ku: "دوای کەمێک" },
  last_label_i18n: { ar: "واللي يبقى", en: "What stays", ku: "ئەوەی دەمێنێتەوە" },
};

/** The glass is one photo cut in three: its surface and its base keep their
 *  shape while the perfume between them grows with what floats in it. */
const CSS = `
.glass{position:relative;isolation:isolate;overflow:clip;color:#2b1505;--in:13.5vw}
.glass-photo{position:absolute;inset:0;z-index:-1;display:grid;grid-template-rows:auto minmax(0,1fr) auto}
.glass-photo>span{position:relative;display:block;overflow:hidden}
.glass-photo>span>span{position:absolute;inset-inline:0}
.glass-top{aspect-ratio:1170/458.5;-webkit-mask-image:linear-gradient(#0000,#000 58%);mask-image:linear-gradient(#0000,#000 58%)}
.glass-top>span{top:0;height:454.55%}
.glass-mid{margin-block:-1px}
.glass-mid>span{height:192.31%;top:-42.31%}
.glass-end{aspect-ratio:1170/541.8}
.glass-end>span{bottom:0;height:384.62%}
.glass-name{height:26.6vw;display:flex;align-items:flex-end;padding:0 var(--in) .1em;font-size:2.9rem;line-height:1}
.glass-in{display:grid;gap:2.1rem;padding:10vw var(--in) 34vw}
.glass-moment h3{font-size:1.75rem;line-height:1.1}
.glass-drops{--g:3.2vw;display:flex;flex-wrap:wrap;gap:.7rem var(--g);margin-top:.7rem}
.glass-drop{width:var(--d);text-align:center;font-weight:600;line-height:1.25}
.glass-drop>span{position:relative;display:block;aspect-ratio:1;margin-bottom:.35rem}
.glass-drop:nth-child(3n+2)>span{translate:0 .3rem}
.glass-drop:nth-child(3n)>span{translate:0 -.2rem}
@media (min-width:768px){
.glass{--in:8.5vw}
.glass-top{aspect-ratio:2400/404.1}
.glass-top>span{height:333.33%}
.glass-mid>span{height:208.33%;top:-62.5%}
.glass-end{aspect-ratio:2400/296.4}
.glass-end>span{height:454.55%}
.glass-name{height:11.4vw;font-size:min(5.4rem,8vw)}
.glass-in{grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:2.6vw;padding:3.4vw var(--in) 9.5vw}
.glass-moment{margin-top:calc(var(--i)*4.2vw)}
.glass-moment h3{font-size:min(2.6rem,3.4vw)}
.glass-drops{--g:1.6vw;row-gap:1.1rem;margin-top:1.1rem}
.glass-drop{font-size:min(1.15rem,1.5vw)}
}
@media (prefers-reduced-motion:no-preference){
@supports (animation-timeline:view()){
.glass-drop{animation:glass-rise linear both;animation-timeline:view();animation-range:entry -10% cover calc(30% + var(--k)*3%)}
}
}
@keyframes glass-rise{from{transform:translateY(calc(5rem + var(--k)*1.4rem)) scale(.72)}to{transform:none}}
`;

interface Float {
  word: string;
  image: string;
}

interface Moment {
  key: string;
  label: string;
  drops: Float[];
}

/** What floats in the bottle, first smelled first. */
export function momentsOf(p: Product, props: Props, locale: LocaleCode): Moment[] {
  const groups = noteGroups(p, locale);
  if (groups.length === 0) {
    const found = dropsOf(p, locale);
    return found.length < 2 ? [] : [{ key: "all", label: "", drops: found.map((d) => ({ word: d.label, image: d.image })) }];
  }
  const labels: Record<string, string> = {
    top: resolveI18n(props.first_label_i18n, locale),
    heart: resolveI18n(props.middle_label_i18n, locale),
    base: resolveI18n(props.last_label_i18n, locale),
  };
  return groups.map((g) => ({
    key: g.key,
    label: labels[g.key] || g.label,
    drops: g.notes.map((word) => ({ word, image: dropFor(word, locale)?.image ?? CLEAR_DROP })),
  }));
}

/** Few drops are big, many are small, and a row always fits the glass. */
const sizeOf = (count: number, alone: boolean) => {
  const across = Math.min(Math.max(count, 2), alone ? 4 : 3);
  return across === 2 ? "min(8.5rem, 34vw, 100%)" : across === 3 ? "min(8.5rem, (100% - 2 * var(--g)) / 3)" : "min(9.5rem, 44%)";
};

function Glass() {
  const photo = <ScenePhoto src={`${PHOTOS}/inside.webp`} wide={`${PHOTOS}/inside-wide.webp`} wideFrom={768} className="object-fill" />;
  return (
    <div aria-hidden="true" className="glass-photo">
      <span className="glass-top"><span>{photo}</span></span>
      <span className="glass-mid"><span>{photo}</span></span>
      <span className="glass-end"><span>{photo}</span></span>
    </div>
  );
}

function ScentMomentsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const moments = momentsOf(p, props, locale);
  if (moments.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);
  return (
    <section
      data-scent-moments=""
      aria-label={heading || say(locale, "مكونات العطر", "Notes")}
      className={cn("glass font-bk-body", rtl ? "text-right [direction:rtl]" : "text-left")}
    >
      <style href="bk-scent-moments" precedence="bk-sections">{CSS}</style>
      <Glass />
      {heading ? <h2 className="glass-name font-bk-display font-black">{heading}</h2> : <div className="glass-name" />}
      <div className="glass-in" style={{ "--n": moments.length } as CSSProperties}>
        {moments.map((m, i) => (
          <div key={m.key} className="glass-moment" style={{ "--i": i } as CSSProperties}>
            {m.label && <h3 className="font-bk-display font-extrabold">{m.label}</h3>}
            <ul className="glass-drops" style={{ "--d": sizeOf(m.drops.length, moments.length === 1) } as CSSProperties}>
              {m.drops.map((d, k) => (
                <li key={`${d.word}-${k}`} className="glass-drop" style={{ "--k": k % 3 } as CSSProperties}>
                  <span><FillPhoto src={d.image} sizes="140px" className="object-contain" /></span>
                  {d.word}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "scent_moments",
  category: "products",
  name: { en: "Inside the bottle", ar: "جوّا القنينة" },
  description: {
    en: "The perfume's notes float inside the bottle as drops: what you smell first on top, what stays at the bottom. Fill in the notes on the product.",
    ar: "مكونات العطر تطفو جوّا القنينة: أول شي تشمه فوگ، واللي يبقى جوّا. اكتب مكونات العطر بصفحة المنتج.",
  },
  thumbnail: "/sections/scent_moments.svg",
  valid_on: ["product"],
  needsProductAttributes: true,
  schema,
  defaultProps,
  render: ScentMomentsRender,
};

registerSection(definition);
export default definition;
