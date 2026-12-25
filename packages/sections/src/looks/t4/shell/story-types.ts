import type { LocaleCode } from "@scheniders/shared";
import type { ProductStory } from "./product-story";

export interface StoryProps {
  story: ProductStory;
  /** The merchant's own heading; empty = none is drawn. */
  heading: string;
  locale: LocaleCode;
}
