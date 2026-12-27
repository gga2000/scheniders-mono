// =====================================================================
// Section — laptop_open
// =====================================================================
// A closed laptop on a blue table in hard sun, painted the blue of the wall. It
// opens, its shadow grows out over the table, and on the screen is a desktop:
// one folder for each thing people buy a laptop for. A folder opens its laptops
// in a window. The photographed trackpad works: a finger on it moves the big
// arrow, a tap opens what is under it. A mouse over the screen is that arrow.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { foldersOf, KINDS } from "./folders";
import { LaptopOpenClient } from "./laptop_open.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** The line over the folders, on the screen. */
  screen_line_i18n: i18nStringSchema,
  folders: z
    .array(
      z.object({
        /** Its picture, and the words that find its products. */
        kind: z.enum(KINDS),
        label_i18n: i18nStringSchema,
        product_ids: z.array(z.string()).max(8),
      }),
    )
    .min(1)
    .max(4),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "افتح واشتغل", en: "Open up", ku: "بیکەرەوە و کار بکە" },
  body_i18n: { ar: "اختار شنو تسوي عليه، ويطلعلك لابتوبه.", en: "Pick what you do on it and its laptop comes up.", ku: "هەڵبژێرە چی لەسەر دەکەیت، لاپتۆپەکەی دەردەکەوێت." },
  screen_line_i18n: { ar: "شنو تسوي عليه؟", en: "What is it for?", ku: "بۆ چی دەتەوێت؟" },
  folders: [
    { kind: "study", label_i18n: { ar: "دراسة", en: "Study", ku: "خوێندن" }, product_ids: [] },
    { kind: "work", label_i18n: { ar: "شغل", en: "Work", ku: "کار" }, product_ids: [] },
    { kind: "design", label_i18n: { ar: "تصميم", en: "Design", ku: "دیزاین" }, product_ids: [] },
    { kind: "games", label_i18n: { ar: "ألعاب", en: "Games", ku: "یاری" }, product_ids: [] },
  ],
};

function LaptopOpenRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <LaptopOpenClient
      heading={resolveI18n(props.heading_i18n, locale)}
      body={resolveI18n(props.body_i18n, locale)}
      line={resolveI18n(props.screen_line_i18n, locale)}
      folders={foldersOf(props.folders, ctx)}
      shop={ctx.tenant.business_name}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "laptop_open",
  category: "hero",
  name: { en: "The laptop that opens", ar: "اللابتوب يفتح" },
  description: {
    en: "A laptop opens in a blue room, and its desktop has a folder for each thing people buy a laptop for. The trackpad in the photo works.",
    ar: "لابتوب يفتح بغرفة زرگة، وعلى شاشته فولدر لكل شي الناس تشتري لابتوب علموده. والماوس پاد اللي بالصورة يشتغل بالإصبع.",
  },
  thumbnail: "/sections/laptop_open.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("folders", "product_ids"),
  render: LaptopOpenRender,
};

registerSection(definition);
export default definition;
