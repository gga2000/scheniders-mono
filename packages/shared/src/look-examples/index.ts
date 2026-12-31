// Example products of the templates that bring their own set, by template id.

import type { LookExample } from "./types";
import { T1_EXAMPLES } from "./t1";
import { T2_EXAMPLES } from "./t2";
import { T3_EXAMPLES } from "./t3";
import { T4_EXAMPLES } from "./t4";
import { T5_EXAMPLES } from "./t5";
import { T6_EXAMPLES } from "./t6";
import { T7_EXAMPLES } from "./t7";
import { T9_EXAMPLES } from "./t9";
import { T10_EXAMPLES } from "./t10";

export type { LookExample, LookExampleReview } from "./types";

export const LOOK_EXAMPLES: Record<string, LookExample[]> = {
  ...T1_EXAMPLES,
  ...T2_EXAMPLES,
  ...T3_EXAMPLES,
  ...T4_EXAMPLES,
  ...T5_EXAMPLES,
  ...T6_EXAMPLES,
  ...T7_EXAMPLES,
  ...T9_EXAMPLES,
  ...T10_EXAMPLES,
};

/** The template's own examples; none for a template without a set. */
export function lookExamplesFor(templateId: string | undefined): LookExample[] {
  return templateId && Object.hasOwn(LOOK_EXAMPLES, templateId) ? LOOK_EXAMPLES[templateId] : [];
}
