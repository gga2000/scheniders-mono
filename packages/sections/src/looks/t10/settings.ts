// The settings more than one part of this look has. No drawing in here: the
// store editor reads them in the merchant's browser, which gets no drawing.

import { z } from "zod";
import { i18nStringOptional, i18nStringSchema } from "../../_schema";
import type { IconName } from "./icons";

/** The icons a shop can put beside a promise or a step. */
export const ICON_NAMES = ["truck", "shield", "cash", "gift"] as const satisfies readonly IconName[];

/** The road an order takes, from the form to the door (./road draws it). */
export const roadSchema = z.object({
  kicker_i18n: i18nStringOptional,
  heading_i18n: i18nStringSchema,
  steps: z
    .array(
      z.object({
        /** A number drawn large, with its unit: «24» «ساعة». */
        big: z.string().optional(),
        unit_i18n: i18nStringOptional,
        title_i18n: i18nStringSchema,
        body_i18n: i18nStringOptional,
        chip_i18n: i18nStringOptional,
        icon: z.enum(ICON_NAMES).optional().catch(undefined),
      }),
    )
    .min(2)
    .max(5),
  /** What a buyer wrote somewhere else, and where. */
  comment: z.object({ lead_i18n: i18nStringOptional, text_i18n: i18nStringSchema, by_i18n: i18nStringSchema }).optional(),
  /** The shop's promise: a number in gold, and the page that holds its terms. */
  promise: z
    .object({
      big: z.string(),
      unit_i18n: i18nStringSchema,
      title_i18n: i18nStringSchema,
      body_i18n: i18nStringOptional,
      link_label_i18n: i18nStringOptional,
      link_href: z.string().optional(),
    })
    .optional(),
});

export type RoadProps = z.infer<typeof roadSchema>;
