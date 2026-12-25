// =====================================================================
// Section — length_guide
// =====================================================================
// Abayas are sold by length, and the number says little to someone who has
// not measured. Here each length hangs from the rail, drawn to scale beside
// the others with its centimetres under it, and one line says how to
// measure. The numbers are inches from the shoulder to the hem (52 is
// 132 cm); a shop that cuts differently writes its own.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { RailLine, RailStyle } from "./parts";
import { railString } from "./strings";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  body_i18n: i18nStringOptional,
  lengths: z.array(z.object({ size: z.string(), length_cm: z.number().positive().max(250) })).max(6),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو طولچ بالعباية؟", en: "Which length is yours?", ku: "درێژی عەباکەت چەندە؟" },
  body_i18n: {
    ar: "جيبي عباية تلبسيها ومرتاحة بيها، وقيسيها من أعلى الكتف لحد الحاشية. أقرب رقم هو مقاسچ.",
    en: "Take an abaya you already like wearing and measure it from the top of the shoulder to the hem. The nearest number is your size.",
    ku: "عەبایەک بهێنە کە بە دڵتە، لە سەری شانەوە تا دامێنی بپێوە. نزیکترین ژمارە قەبارەی تۆیە.",
  },
  lengths: [
    { size: "52", length_cm: 132 },
    { size: "54", length_cm: 137 },
    { size: "56", length_cm: 142 },
    { size: "58", length_cm: 147 },
  ],
};

/** Height of the longest garment in the drawing, in its own units. */
const LONGEST = 190;

/** An abaya on its hanger, `h` units from shoulder to hem. */
function Garment({ h }: { h: number }) {
  const hem = 24 + h;
  return (
    <svg aria-hidden="true" viewBox={`0 0 100 ${LONGEST + 34}`} className="block h-auto w-full overflow-visible">
      <path d="M50 22V-2a4 4 0 1 0-7 1.5" className="fill-none stroke-bk-ink/60" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d={`M42 24Q50 32 58 24Q70 26 75 34Q84 62 94 101L78 108Q74 88 69 74Q75 ${h * 0.6} 80 ${hem}Q50 ${hem + 6} 20 ${hem}Q25 ${h * 0.6} 31 74Q26 88 22 108L6 101Q16 62 25 34Q30 26 42 24Z`}
        className="fill-bk-surface-alt stroke-bk-ink" strokeWidth="1.4" strokeLinejoin="round"
      />
      <path d={`M50 30V${hem + 2}`} className="stroke-bk-ink/35" strokeWidth=".9" />
    </svg>
  );
}

function LengthGuide({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const rows = props.lengths.filter((l) => l.size.trim());
  if (rows.length === 0) return null;
  const locale = ctx.runtime.locale;
  const longest = Math.max(...rows.map((l) => l.length_cm));
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  const body = resolveI18n(props.body_i18n, locale).trim();
  return (
    <section className={cn("ra-wall overflow-x-clip px-5 py-16 lg:px-8 lg:py-28", readsRtl(locale) ? "[direction:rtl] text-right" : "text-left")}>
      <RailStyle />
      <div className="mx-auto max-w-[var(--look-room,80rem)] lg:grid lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-20">
        <div>
          {heading && (
            <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[32px] leading-[1.6] text-bk-ink lg:text-[48px] lg:leading-[1.5]">
              {heading}
            </h2>
          )}
          {body && (
            <p data-i18n-field="body_i18n" className="mt-2 max-w-[44ch] font-bk-body text-base leading-[1.9] text-bk-ink-soft">
              {body}
            </p>
          )}
        </div>
        <div className="relative mt-10 lg:mt-0">
          <RailLine className="absolute -inset-x-[100vw] top-0" />
          <ul className="relative grid gap-x-3 pt-[5px] lg:gap-x-8" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 9rem))` }}>
            {rows.map((l) => (
              <li key={l.size} className="flex flex-col items-center text-center">
                <Garment h={(l.length_cm / longest) * LONGEST} />
                <bdi className="mt-3 font-bk-display text-[28px] leading-[1.4] tabular-nums text-bk-ink lg:text-[36px]">{l.size}</bdi>
                <span className="font-bk-body text-sm tabular-nums text-bk-ink-soft">{railString("cm", locale, l.length_cm)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "length_guide",
  category: "content",
  name: { en: "Length guide", ar: "دليل الأطوال" },
  description: {
    en: "Each length hanging side by side, drawn to scale, with its centimetres and how to measure.",
    ar: "كل طول معلّق يم الثاني بنفس النسبة، وياه السنتيمتر وطريقة القياس.",
  },
  thumbnail: "/sections/length_guide.svg",
  valid_on: ["home", "category", "product", "about", "faq"],
  schema,
  defaultProps,
  render: LengthGuide,
};

registerSection(definition);
export default definition;
