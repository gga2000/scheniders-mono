// =====================================================================
// Section — lens_colours
// =====================================================================
// The light a pair of tinted glasses throws on a wall. The shopper picks a
// lens and its colour spreads over the wall and into the big word above.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { Art, photosOf } from "../scene";
import { StageStyle } from "../stage";
import type { LensColour } from "./lens-wall.client";
import { LensWall } from "./lens-wall.lazy";

const photo = photosOf("t5_lens");

const CSS = `
.bk-lc{--ground:#ebe6df;--ink:#15130f}
.bk-lc-all{position:absolute;inset:0}
.bk-lc-scene{--h:max(100cqh,177.78cqw);position:absolute;left:50%;bottom:0;height:var(--h);aspect-ratio:1000/1781;translate:-50% 0}
.bk-lc-scene>picture>img{position:absolute;inset:0;width:100%;height:100%;display:block}
.bk-lc-light{position:absolute;left:10%;top:40%;width:90%;height:60%;opacity:0}
.bk-lc-light img{width:100%;height:100%;display:block}
.bk-lc-light[data-state]{opacity:1}
.bk-lc-light[data-state=on]{z-index:1;animation:bk-lc-spread .9s cubic-bezier(.3,.1,.2,1)}
@keyframes bk-lc-spread{from{clip-path:circle(0 at 46% 45%)}to{clip-path:circle(100% at 46% 45%)}}
.bk-lc-lead{margin:0;font-size:19px;font-weight:600;line-height:1.5}
.bk-lc-name{margin:0;font-family:var(--bk-font-display);font-weight:700;font-size:min(27cqw,17cqh);line-height:1.3;padding-top:.05em;color:var(--dot);transition:color .4s;animation:bk-s5-in .5s cubic-bezier(.2,.8,.2,1)}
.bk-lc-row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.bk-lc-row>a{flex:0 1 184px;min-width:0;min-height:56px;padding:0 12px;border-radius:28px;background:#15130f;color:#f7f2e8;display:grid;place-items:center;font-weight:700;font-size:16px;white-space:nowrap}
.bk-lc-row>div{display:flex}
.bk-lc-row button{position:relative;width:41px;height:52px;border:0;padding:0;background:none;cursor:pointer}
.bk-lc-row button::before{content:"";position:absolute;left:50%;top:50%;width:32px;height:32px;translate:-50% -50%;border-radius:50%;background:var(--c);box-shadow:0 0 0 2.5px #f7f2e8;transition:box-shadow .25s,scale .25s}
.bk-lc-row button[aria-pressed=true]::before{scale:1.06;box-shadow:0 0 0 2.5px #f7f2e8,0 0 0 5.5px #15130f}
@media (min-width:760px){
.bk-lc-scene{--h:max(100cqh,56.14cqw);left:auto;right:0;bottom:calc((100cqh - var(--h))*.4);aspect-ratio:2200/1235;translate:none}
.bk-lc-light{left:42%;top:10%;width:58%;height:90%}
@keyframes bk-lc-spread{from{clip-path:circle(0 at 53% 60%)}to{clip-path:circle(100% at 53% 60%)}}
.bk-lc-lead{font-size:22px}
.bk-lc-name{font-size:min(13cqw,30cqh)}
.bk-lc-row{justify-content:flex-start;gap:22px}
.bk-lc-row button{width:48px}
}
@media (prefers-reduced-motion:reduce){.bk-lc-light[data-state=on],.bk-lc-name{animation:none}}
`;

const SHADES = ["amber", "green", "blue", "red"] as const;
type Shade = (typeof SHADES)[number];

const schema = z.object({
  heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  colours: z
    .array(
      z.object({
        shade: z.enum(SHADES),
        name_i18n: i18nStringSchema,
        /** Where the button goes while this lens is on. */
        href: urlString,
      }),
    )
    .max(4),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "كل عدسة وجوّها", en: "Every lens has its mood", ku: "هەر هاوێنەیەک حاڵێکی هەیە" },
  button_label_i18n: { ar: "شوف النظارات", en: "See the glasses", ku: "چاویلکەکان ببینە" },
  colours: [
    { shade: "amber", name_i18n: { ar: "عسلي", en: "Amber", ku: "هەنگوینی" }, href: "/products" },
    { shade: "green", name_i18n: { ar: "أخضر", en: "Green", ku: "سەوز" }, href: "/products" },
    { shade: "blue", name_i18n: { ar: "أزرق", en: "Blue", ku: "شین" }, href: "/products" },
    { shade: "red", name_i18n: { ar: "أحمر", en: "Red", ku: "سوور" }, href: "/products" },
  ],
};

const LENS_COLOUR = { ar: "لون العدسة", en: "Lens colour", ku: "ڕەنگی هاوێنە" };

/** The photo itself is amber; the others are laid over its light. */
const LIGHT: Record<Shade, Pick<LensColour, "dot" | "tall" | "wide">> = {
  amber: { dot: "#c56a06" },
  green: { dot: "#14693f", tall: photo("light-green"), wide: photo("light-green-wide") },
  blue: { dot: "#1a46b0", tall: photo("light-blue"), wide: photo("light-blue-wide") },
  red: { dot: "#cf2438", tall: photo("light-red"), wide: photo("light-red-wide") },
};

function LensColoursRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  if (props.colours.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);
  return (
    <section className="bk-s5 bk-lc">
      <StageStyle />
      <style href="bk-lens-colours" precedence="bk-sections">
        {CSS}
      </style>
      <LensWall
        colours={props.colours.map((c, i) => ({ id: `${c.shade}-${i}`, name: resolveI18n(c.name_i18n, locale), href: c.href, ...LIGHT[c.shade] }))}
        cta={resolveI18n(props.button_label_i18n, locale)}
        coloursLabel={resolveI18n(LENS_COLOUR, locale)}
        rtl={readsRtl(locale)}
        photo={<Art tall={photo("light-amber")} wide={photo("light-amber-wide")} vw={[125, 100]} />}
      >
        {heading && (
          <h2 className="bk-lc-lead" data-i18n-field="heading_i18n">
            {heading}
          </h2>
        )}
      </LensWall>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "lens_colours",
  category: "content",
  name: { en: "Lens colours on the wall", ar: "ألوان العدسات" },
  description: {
    en: "The light of a coloured lens on a wall. Each colour takes its own name and its own link.",
    ar: "ضوّة العدسة الملونة على الحايط. كل لون إله اسمه ورابطه.",
  },
  thumbnail: "/sections/lens_colours.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: LensColoursRender,
};

registerSection(definition);
export default definition;
