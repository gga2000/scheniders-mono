// =====================================================================
// Section — stage_tape
// =====================================================================
// A tailor's tape measure for growing: each mark is a stage, and pulling
// the tape brings the things for that stage. A stage is a word the store's
// products carry ("من الولادة"); one that no product carries is not on the
// tape, so a mark never leads to nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { matchesQuery } from "../../../helpers/product-search";
import { searchHref, slim } from "../shared";
import { StageTapeClient } from "./stage_tape.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  items: z.array(z.object({ label_i18n: i18nStringSchema, search_word_i18n: i18nStringSchema })).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد عمره هسه؟", en: "How old now?", ku: "ئێستا تەمەنی چەندە؟" },
  items: [],
};

function StageTapeRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const stages = props.items.flatMap((it) => {
    const word = resolveI18n(it.search_word_i18n, locale).trim();
    const label = resolveI18n(it.label_i18n, locale);
    if (!word || !label) return [];
    const products = ctx.products.filter((p) => !p.is_archived && p.image_url && matchesQuery(p, word, locale)).slice(0, 4);
    return products.length > 0 ? [{ label, href: searchHref(word), products: products.map(slim) }] : [];
  });
  if (stages.length < 2) return null;
  return <StageTapeClient heading={resolveI18n(props.heading_i18n, locale)} stages={stages} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "stage_tape",
  category: "products",
  name: { en: "Growing tape measure", ar: "شريط الأعمار" },
  description: {
    en: "A tape measure of stages. The shopper pulls it to a stage and sees the products that mention it.",
    ar: "شريط قياس بيه مراحل العمر. الزبون يسحبه على مرحلة ويشوف المنتجات اللي تذكرها.",
  },
  thumbnail: "/sections/stage_tape.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: StageTapeRender,
};

registerSection(definition);
export default definition;
