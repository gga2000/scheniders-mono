// =====================================================================
// Section — texture_words
// =====================================================================
// How it feels, close up: a full-width macro of a texture with the
// textures' names stacked over it, large. Tapping a name spreads its photo
// from under the finger. Each name can lead to its products.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { TextureWordsClient } from "./texture_words.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  items: z
    .array(
      z.object({
        label_i18n: i18nStringSchema,
        body_i18n: i18nStringOptional,
        image_url: urlString,
        /** The photo is dark: light words over it. */
        dark: z.boolean(),
        href: z.string(),
      }),
    )
    .max(4),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شلون ملمسه؟", en: "How does it feel?", ku: "هەستی چۆنە؟" },
  items: [],
};

function TextureWordsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const items = props.items
    .filter((i) => i.image_url)
    .map((i) => ({
      label: resolveI18n(i.label_i18n, locale),
      body: resolveI18n(i.body_i18n, locale),
      image: i.image_url,
      dark: i.dark,
      href: i.href,
    }));
  if (items.length === 0) return null;
  return <TextureWordsClient heading={resolveI18n(props.heading_i18n, locale)} items={items} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "texture_words",
  category: "content",
  name: { en: "Textures close up", ar: "الملمس عن قرب" },
  description: {
    en: "A big close-up of a texture with large names over it. Tapping a name spreads its photo across the section.",
    ar: "صورة قريبة كبيرة للملمس وفوكاها أسماء كبيرة. تضغط الاسم وتنفرش صورته على القسم كله.",
  },
  thumbnail: "/sections/texture_words.svg",
  valid_on: ["home", "about", "product"],
  schema,
  defaultProps,
  render: TextureWordsRender,
};

registerSection(definition);
export default definition;
