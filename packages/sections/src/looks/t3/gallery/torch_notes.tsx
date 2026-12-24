// =====================================================================
// Section — torch_notes
// =====================================================================
// The raw materials in a dark room: four photos and one lamp. The light
// drifts by itself until the shopper takes it with a finger or the
// pointer. Each material leads to the products that carry its word; one
// that no product mentions is left out.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { hasMatch, searchHref } from "../shared";
import { TorchNotesClient } from "./torch_notes.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  items: z
    .array(z.object({ label_i18n: i18nStringSchema, image_url: urlString, search_word_i18n: i18nStringSchema }))
    .max(6),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "اختار من ريحته", en: "Choose by what it is made of", ku: "بە بۆن هەڵبژێرە" },
  sub_i18n: { ar: "حرّك الضو بإصبعك", en: "Move the light with your finger", ku: "ڕووناکییەکە بجوڵێنە" },
  items: [],
};

function TorchNotesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const items = props.items.flatMap((it) => {
    const word = resolveI18n(it.search_word_i18n, locale).trim();
    if (!it.image_url || !word || !hasMatch(word, ctx)) return [];
    return [{ label: resolveI18n(it.label_i18n, locale), image: it.image_url, href: searchHref(word) }];
  });
  if (items.length < 2) return null;
  return (
    <TorchNotesClient heading={resolveI18n(props.heading_i18n, locale)} sub={resolveI18n(props.sub_i18n, locale)} items={items} locale={locale} />
  );
}

const definition: SectionDefinition<Props> = {
  type: "torch_notes",
  category: "products",
  name: { en: "Notes by lamplight", ar: "المكونات بالضو" },
  description: {
    en: "Dark photos of what your products are made of, lit by a lamp the shopper moves. Each one opens the products that mention it.",
    ar: "صور غامقة لمكونات منتجاتك يضويها ضو يحركه الزبون. كل وحدة تفتح المنتجات اللي بيها هالمكوّن.",
  },
  thumbnail: "/sections/torch_notes.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: TorchNotesRender,
};

registerSection(definition);
export default definition;
