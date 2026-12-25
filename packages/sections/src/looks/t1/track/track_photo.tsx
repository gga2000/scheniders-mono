// =====================================================================
// Section — track_photo
// =====================================================================
// One photo from edge to edge, with a short line and a button painted in the
// lane on the reading side. The template's own photo is a track seen from
// straight above, its lines measured (first line at 10.56% of the width,
// then one every 15.78%): it is scaled and placed so those lines land on
// the product grid's lane lines above it. A photo the merchant puts there
// has other lines, or none, so it simply fills the band.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";

const schema = z.object({
  image_url: z.string().describe("image"),
  heading_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string().optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  image_url: "",
  heading_i18n: { ar: "البس وانطلق", en: "Lace up and go", ku: "لەبەری بکە و بڕۆ" },
  cta_label_i18n: { ar: "شوف كل المنتجات", en: "See all products", ku: "هەموو بەرهەمەکان ببینە" },
  cta_href: "/products",
};

/** The template's photo, whose painted lines are known. */
const MEASURED = /\/t1_track\/scene\.webp$/;
const FIRST_LINE = 0.1056;
const LINE_STEP = 0.1578;

/** Photo width and offset, in percent of the band, that put photo line
 *  `atLine` on the band's left edge with one photo lane per grid column. */
function onLanes(columns: number, atLine: number): { width: string; left: string } {
  const width = 100 / (columns * LINE_STEP);
  return { width: `${width.toFixed(2)}%`, left: `${(-(FIRST_LINE + atLine * LINE_STEP) * width).toFixed(2)}%` };
}
const PHONE = onLanes(2, 1);
const TABLET = onLanes(3, 1);
const WIDE = onLanes(4, 0);

const CSS = `
.tk-photo-lanes{--cols:2;position:relative;overflow:hidden;aspect-ratio:390/640;color:var(--bk-ink,#f7f2e8);background:var(--bk-surface)}
.tk-shot{position:absolute;inset:0}
.tk-shot[data-measured]{inset:auto;top:-73%;left:${PHONE.left};width:${PHONE.width};aspect-ratio:3/4}
.tk-say{position:absolute;inset-block:0;inset-inline-start:0;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;width:calc((100% + var(--ln))/var(--cols));padding:16px 14px 20px;text-align:start}
.tk-photo-lanes:not([data-lanes]) .tk-say{width:100%;background:linear-gradient(to top,rgb(0 0 0/.6),rgb(0 0 0/.2) 60%,rgb(0 0 0/.45))}
.tk-say-word{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(2rem,10.6vw,3.25rem);line-height:1.3}
.tk-say-go{display:inline-flex;min-height:48px;align-items:center;justify-content:center;padding:8px 14px;background:var(--bk-primary);color:var(--bk-secondary);font-weight:800;font-size:15px;line-height:1.3;text-align:center}
.tk-say-go:focus-visible{outline:3px solid var(--bk-secondary);outline-offset:-6px}
@media (min-width:768px){.tk-photo-lanes{--cols:3;aspect-ratio:768/700}.tk-shot[data-measured]{left:${TABLET.left};width:${TABLET.width};top:-88%}}
@media (min-width:1024px){
.tk-photo-lanes{--cols:4;aspect-ratio:1440/800}
.tk-shot[data-measured]{left:${WIDE.left};width:${WIDE.width};top:-149%}
.tk-say{padding:28px 24px 36px}
.tk-say-word{font-size:clamp(2.5rem,4.3vw,4.75rem)}
.tk-say-go{min-height:56px;padding-inline:24px;font-size:18px}
}
`;

function TrackPhoto({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const src = props.image_url.trim();
  if (!src) return null;
  const locale = ctx.runtime.locale;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  const cta = resolveI18n(props.cta_label_i18n, locale).trim();
  const href = props.cta_href?.trim();
  const measured = MEASURED.test(src);
  return (
    <section data-track-photo data-lanes={measured || undefined} className="tk-photo-lanes" style={{ "--ln": "4px" } as CSSProperties}>
      <style href="bk-track-photo" precedence="bk-sections">
        {CSS}
      </style>
      <div className="tk-shot" data-measured={measured || undefined}>
        <Image
          src={src}
          alt=""
          fill
          sizes={measured ? "(min-width: 1024px) 160vw, 320vw" : "100vw"}
          unoptimized={!isOptimizableImageHost(src)}
          className="object-cover"
        />
      </div>
      <div className={cn("tk-say", readsRtl(locale) && "[direction:rtl]")} style={readsRtl(locale) ? { left: "auto", right: 0 } : undefined}>
        {heading && (
          <h2 data-i18n-field="heading_i18n" className="tk-say-word">
            {heading}
          </h2>
        )}
        {cta && href && (
          <StoreLink href={href} data-i18n-field="cta_label_i18n" className="tk-say-go">
            {cta}
          </StoreLink>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "track_photo",
  category: "content",
  name: { en: "Track photo", ar: "صورة المضمار" },
  description: {
    en: "One photo from edge to edge with a short line and a button painted in its lane.",
    ar: "صورة وحدة بعرض الشاشة، وعليها جملة قصيرة وزر مرسومين بخطهم.",
  },
  thumbnail: "/sections/track_photo.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: TrackPhoto,
};

registerSection(definition);
export default definition;
