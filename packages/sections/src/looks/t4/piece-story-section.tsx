// =====================================================================
// Section — piece_story
// =====================================================================
// What the shop wrote about the product, given a page of its own: the
// description set large when it is short, the highlight cards, the size
// and specs, and the shop's own page parts. Each look draws the same words
// its own way. A product with nothing written shows nothing.
// =====================================================================

import type { ReactNode } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { DaftarStory } from "./daftar/story";
import { DarStory } from "./dar/story";
import { SellaStory } from "./sella/story";
import { productStory } from "./shell/product-story";
import type { StoryProps } from "./shell/story-types";
import { SiniyaStory } from "./siniya/story";
import { WardaStory } from "./warda/story";

const STYLES = ["wall", "syrup", "panel", "tags", "page"] as const;

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** How the words are drawn. */
  story_style: z.enum(STYLES),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: undefined,
  story_style: "wall",
};

const DRAWN: Record<Props["story_style"], (props: StoryProps) => ReactNode> = {
  wall: DarStory,
  syrup: SiniyaStory,
  panel: SellaStory,
  tags: WardaStory,
  page: DaftarStory,
};

function ProductStoryRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const story = ctx.product ? productStory(ctx.product, locale) : null;
  if (!story) return null;
  const Story = DRAWN[props.story_style];
  return <Story story={story} heading={resolveI18n(props.heading_i18n, locale)} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "piece_story",
  category: "story",
  name: { en: "About the product", ar: "عن المنتج" },
  description: {
    en: "The product's description set large, with its highlight cards, size, specs and page parts. Hidden when the product has none.",
    ar: "وصف المنتج مكتوب بخط كبير ويا مميزاته وقياسه ومواصفاته. إذا المنتج ما بيه وصف، ما يطلع.",
  },
  showsWhen: { en: "Shows on products that have a description, highlights or details.", ar: "يظهر بالمنتجات اللي عليها وصف أو مميزات أو مواصفات.", at: "products", waitsFor: "product" },
  thumbnail: "/sections/piece_story.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductStoryRender,
};

registerSection(definition);
export default definition;
