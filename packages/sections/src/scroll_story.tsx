// =====================================================================
// Section — scroll_story
// =====================================================================
// "How it works" told while the shopper scrolls: the section is one
// screen tall per step and its stage sticks to the top, so the product
// stays in the middle while the step text, the tint and the dots change.
// The page always scrolls at the finger's speed (no hijacking); the step
// only follows how far the shopper has gone.
//
// With reduced motion (the shopper's setting or the brand kit's motion
// off) the steps render as a plain stacked list, each on its own tint.
//
// Ships EMPTY: steps describe the merchant's own product, so a template
// can never seed them. No steps -> the section renders nothing.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { ScrollStoryRender } from "./scroll_story.lazy";
import { withClientContext } from "./helpers/client-context";
import { MAX_STORY_STEPS } from "./scroll_story.steps";

/** Brand colours a step can sit on; text takes the matching "on" colour. */
export const STORY_TINTS = ["surface_alt", "accent", "secondary", "primary", "surface"] as const;

const stepSchema = z.object({
  title_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** Keep the product the same size and place in every step's photo, so
   *  the cross-fade reads as one object changing, not a slideshow. */
  image_url: z.string().describe("image").optional(),
  tint: z.enum(STORY_TINTS).optional().catch(undefined),
  /** Optional big number on the photo, e.g. "30" + «ثانية». */
  badge_value: z.string().optional(),
  badge_label_i18n: i18nStringOptional,
});

const schema = z.object({
  eyebrow_i18n: i18nStringOptional,
  steps: z.array(stepSchema).max(MAX_STORY_STEPS),
});

export type Props = z.infer<typeof schema>;
export type StoryStep = Props["steps"][number];

const defaultProps: Props = {
  eyebrow_i18n: { ar: "شلون يشتغل", en: "How it works", ku: "چۆن کار دەکات" },
  // Empty on purpose: the steps are facts about the merchant's product.
  steps: [],
};

const definition: SectionDefinition<Props> = {
  type: "scroll_story",
  category: "story",
  name: { en: "Scroll story", ar: "قصة بالتمرير" },
  description: {
    en: "2 to 4 steps that change as the shopper scrolls, with the product pinned in the middle.",
    ar: "من 2 إلى 4 خطوات تتبدل ويّا التمرير، والمنتج ثابت بالنص.",
  },
  thumbnail: "/sections/scroll_story.svg",
  valid_on: ["home", "product"],
  schema,
  defaultProps,
  render: withClientContext(ScrollStoryRender),
};

registerSection(definition);
export default definition;
