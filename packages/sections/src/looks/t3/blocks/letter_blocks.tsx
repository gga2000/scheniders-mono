// =====================================================================
// Section — letter_blocks
// =====================================================================
// A small castle of real wooden blocks on a pale sky, with a word on the
// bottom row. Knock any piece and the castle jumps, tumbles and builds
// itself again.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { LetterBlocksClient } from "./letter_blocks.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  sub_i18n: i18nStringOptional,
  /** The word on the bottom blocks, one letter each (up to 5 show). */
  word_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يلا نلعب!", en: "Let's play!", ku: "با یاری بکەین!" },
  sub_i18n: { ar: "ألعاب لكل عمر", en: "Toys for every age", ku: "یاری بۆ هەموو تەمەنێک" },
  word_i18n: { ar: "العب", en: "PLAY", ku: "یاری" },
  button_label_i18n: { ar: "شوف الألعاب", en: "See the toys", ku: "یارییەکان ببینە" },
  button_href: "/products",
};

function LetterBlocksRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const letters = Array.from(resolveI18n(props.word_i18n, locale).replace(/\s/g, "")).slice(0, 5);
  return (
    <LetterBlocksClient
      heading={resolveI18n(props.heading_i18n, locale)}
      sub={resolveI18n(props.sub_i18n, locale)}
      letters={letters}
      button={resolveI18n(props.button_label_i18n, locale)}
      href={props.button_href}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "letter_blocks",
  category: "hero",
  name: { en: "Toy blocks", ar: "مكعبات الحروف" },
  description: {
    en: "A castle of wooden blocks with a word on it. A tap knocks it over and it builds itself again.",
    ar: "قلعة مكعبات خشب مكتوبة عليها كلمة. ضغطة وحدة توقّعها وترجع تتركب وحدها.",
  },
  thumbnail: "/sections/letter_blocks.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: LetterBlocksRender,
};

registerSection(definition);
export default definition;
