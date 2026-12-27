import type { CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { Card5 } from "../card";
import { caseWidth } from "../facts";
import { photosOf } from "../scene";
import { shelfOf, WIDE_ON_COMPUTER, WIDE_ON_PHONE } from "../shelf";
import type { LookCardProps } from "../../types";

const photo = photosOf("t5_misam");

// Colour stands against colour with nothing between, and the words lie under
// each on the page, as on a card of paint. The ring beside the name is as wide
// as the watch: a 44 is drawn larger than a 28.
const CSS = `
.bk-g5-misam{--shot-one:4/5;--shot-wide:1/1;--row5:0rem;--col5:0px;--row5-wide:0rem;--col5-wide:0px;--act:.7rem;margin-inline:-1rem}
.bk-g5-misam .bk-c5-shot img{object-position:50% 64%}
.bk-g5-misam .bk-c5-words{padding:.8rem .8rem 1.5rem 1rem;align-items:center}
.bk-g5-misam .bk-c5 h3{font-weight:700;font-size:1.0625rem}
.bk-g5-misam .bk-c5-price{font-weight:800}
.bk-c5-ring{flex:none;display:grid;place-items:center;width:calc(var(--mm)*1.14px);height:calc(var(--mm)*1.14px);border-radius:50%;border:2px solid currentColor;position:relative;font-size:.8125rem;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
.bk-c5-ring::after{content:"";position:absolute;right:-6px;width:4px;height:7px;border-radius:1px;background:currentColor}
@media (min-width:700px){.bk-g5-misam{margin-inline:0}.bk-g5-misam>${WIDE_ON_COMPUTER} h3{font-size:1.375rem}}
@media (max-width:699px){.bk-g5-misam>${WIDE_ON_PHONE} h3{font-size:1.3rem}}
`;

const WIDTH: Record<LocaleCode, string> = { ar: "قطر الساعة بالملم", en: "Case width in millimetres", ku: "تیرەی کاتژمێر بە میلیمەتر" };

function Ring({ mm, locale }: { mm: number; locale: LocaleCode }) {
  return (
    <span className="bk-c5-ring" style={{ "--mm": mm } as CSSProperties} title={WIDTH[locale]}>
      {mm}
    </span>
  );
}

function MisamCard(props: LookCardProps) {
  const mm = caseWidth(props.product, props.locale);
  return (
    <>
      <style href="bk-t5-card-misam" precedence="bk-sections">
        {CSS}
      </style>
      <Card5 {...props} side={mm !== null && <Ring mm={mm} locale={props.locale} />} />
    </>
  );
}

export const misamGrid = shelfOf("misam", "fives", MisamCard, { tall: photo("arm") });
