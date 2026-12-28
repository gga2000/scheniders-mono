// =====================================================================
// Section — laptop_inside
// =====================================================================
// «شنو بداخله؟»: a laptop comes apart as the shopper scrolls, screen on top
// and shell at the bottom. A tap on a part brings it out, and one plain
// sentence says what to look for in it. Buying advice, not a promise: the
// words speak about laptops, never about this shop's own.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { LaptopInsideClient } from "./laptop_inside.lazy";

export const LAYERS = ["screen", "keys", "board", "battery", "shell"] as const;
export type Layer = (typeof LAYERS)[number];

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  parts: z
    .array(
      z.object({
        /** The layer of the photo it speaks about. */
        part: z.enum(LAYERS),
        name_i18n: i18nStringSchema,
        text_i18n: i18nStringSchema,
      }),
    )
    .min(1)
    .max(LAYERS.length),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو بداخله؟", en: "What's inside?", ku: "چی تێدایە؟" },
  body_i18n: { ar: "اضغط على أي قطعة.", en: "Tap any part.", ku: "دەستی لێ بدە." },
  parts: [
    {
      part: "screen",
      name_i18n: { ar: "الشاشة", en: "Screen", ku: "شاشە" },
      text_i18n: { ar: "14 إنج للجنطة، و15.6 وفوك للميز. ودقتها Full HD على الأقل.", en: "14 inch for the bag, 15.6 and up for the desk. Full HD at least.", ku: "14 ئینج بۆ جانتا، 15.6 و زیاتر بۆ مێز." },
    },
    {
      part: "keys",
      name_i18n: { ar: "الكيبورد", en: "Keyboard", ku: "کیبۆرد" },
      text_i18n: { ar: "اسأل إذا الحروف العربية محفورة لو ستيكر، ترى الستيكر ينمسح.", en: "Ask if the Arabic letters are printed or stickers. Stickers wear off.", ku: "بپرسە پیتەکان چاپکراون یان ستیکەر." },
    },
    {
      part: "board",
      name_i18n: { ar: "المعالج والرام", en: "Processor and memory", ku: "پرۆسێسەر و ڕام" },
      text_i18n: { ar: "8 رام للدراسة، 16 للشغل والتصميم، و32 للمونتاج والألعاب الثگيلة.", en: "8 GB for study, 16 for work and design, 32 for video and heavy games.", ku: "8 بۆ خوێندن، 16 بۆ کار و دیزاین، 32 بۆ مۆنتاج و یاری قورس." },
    },
    {
      part: "battery",
      name_i18n: { ar: "البطارية", en: "Battery", ku: "پاتری" },
      text_i18n: { ar: "شوف رقم الواط ساعة: من 50 وفوك يمشّي نص يوم شغل تقريباً.", en: "Look at the watt-hours: from 50 up it lasts about half a day of work.", ku: "سەیری واتکاتژمێر بکە: لە 50 بەرەو سەر." },
    },
    {
      part: "shell",
      name_i18n: { ar: "الجسم", en: "Body", ku: "لەش" },
      text_i18n: { ar: "المعدن يتحمّل أكثر من البلاستك. وعدّ فتحات الـUSB قبل ما تشتري.", en: "Metal takes more than plastic. And count the USB ports before you buy.", ku: "کانزا بەهێزترە لە پلاستیک." },
    },
  ],
};

function LaptopInsideRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <LaptopInsideClient
      heading={resolveI18n(props.heading_i18n, locale)}
      body={resolveI18n(props.body_i18n, locale)}
      parts={LAYERS.flatMap((layer) => {
        const said = props.parts.map((p) => ({ layer: p.part, name: resolveI18n(p.name_i18n, locale), text: resolveI18n(p.text_i18n, locale) })).find((p) => p.layer === layer && p.name !== "");
        return said ?? [];
      })}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "laptop_inside",
  category: "content",
  name: { en: "What is inside", ar: "شنو بداخله" },
  description: {
    en: "A laptop comes apart as the shopper scrolls. A tap on a part says in one sentence what to look for.",
    ar: "لابتوب ينفك قطعة قطعة من الزبون ينزل بالصفحة. كل قطعة يضغط عليها تگله بجملة وحدة على شنو ينتبه.",
  },
  thumbnail: "/sections/laptop_inside.svg",
  valid_on: ["home", "category", "about", "faq"],
  schema,
  defaultProps,
  render: LaptopInsideRender,
};

registerSection(definition);
export default definition;
