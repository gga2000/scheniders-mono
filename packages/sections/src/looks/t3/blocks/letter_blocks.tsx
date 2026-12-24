// =====================================================================
// Section — letter_blocks
// =====================================================================
// A pile of toy blocks on a sky blue wall: a word in letters at the bottom,
// the shop's toys painted on the blocks above. Knock a letter and the pile
// jumps, tumbles and builds itself again. A toy's block opens the toy.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { chooseProducts, slim } from "../shared";
import { LetterBlocksClient } from "./letter_blocks.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** The word on the bottom blocks, one letter each (up to 5 show). */
  word_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
  /** Toys on the blocks above, in order; empty takes the store's first. */
  product_ids: z.array(z.string()).max(5),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يلا نلعب!", en: "Let's play!", ku: "با یاری بکەین!" },
  word_i18n: { ar: "العب", en: "PLAY", ku: "یاری" },
  button_label_i18n: { ar: "شوف الألعاب", en: "See the toys", ku: "یارییەکان ببینە" },
  button_href: "/products",
  product_ids: [],
};

function LetterBlocksRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const letters = Array.from(resolveI18n(props.word_i18n, locale).replace(/\s/g, "")).slice(0, 5);
  return (
    <LetterBlocksClient
      heading={resolveI18n(props.heading_i18n, locale)}
      letters={letters}
      button={resolveI18n(props.button_label_i18n, locale)}
      href={props.button_href}
      products={chooseProducts(props.product_ids, ctx, 5).map(slim)}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "letter_blocks",
  category: "hero",
  name: { en: "Toy blocks", ar: "مكعبات الحروف" },
  description: {
    en: "A pile of toy blocks with a word and your products on them. A tap on a letter knocks the pile and it builds itself again.",
    ar: "كومة مكعبات بيها كلمة ومنتجاتك. ضغطة على حرف توقّعها وترجع تتركب وحدها.",
  },
  thumbnail: "/sections/letter_blocks.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: LetterBlocksRender,
};

registerSection(definition);
export default definition;
