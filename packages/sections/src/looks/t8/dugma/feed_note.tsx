// =====================================================================
// Section — feed_note
// =====================================================================
// «شكد عندك؟»: three paper notes and a lit slot. The shopper pushes one in,
// the slot swallows it and shows the sum, and what that sum buys falls into
// the tray, the dearest first. The notes are plain paper with a sum on them,
// never a picture of real money.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { chooseProducts, slim } from "../../t3/shared";
import { sumsFor, within } from "./budget";
import { FeedNoteClient } from "./feed_note.lazy";

const MOST = 8;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** On the slot's screen until a note goes in. */
  screen_i18n: i18nStringOptional,
  /** The sums on the notes. Empty means three that fit the shop's prices. */
  sums: z.array(z.number().int().min(0).max(10_000_000)).max(3),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد عندك؟", en: "How much do you have?", ku: "چەندت هەیە؟" },
  screen_i18n: { ar: "دخّل ورقة", en: "Feed a note", ku: "پارەیەک دابنێ" },
  sums: [],
};

function FeedNoteRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const products = chooseProducts([], ctx, ctx.products.length).filter((p) => p.price > 0);
  if (products.length === 0) return null;
  // A row just added in the editor is 0 until its sum is written.
  const own = [...new Set(props.sums)].filter((sum) => sum > 0).sort((a, b) => a - b);
  const sums = own.length > 0 ? own : sumsFor(products.map((p) => p.price));
  return (
    <FeedNoteClient
      key={sums.join()}
      heading={resolveI18n(props.heading_i18n, locale)}
      screen={resolveI18n(props.screen_i18n, locale)}
      notes={sums.map((sum) => ({ sum, products: within(products, sum, MOST).map(slim) }))}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "feed_note",
  category: "products",
  name: { en: "How much do you have", ar: "شكد عندك" },
  description: {
    en: "The shopper feeds a paper note into the machine and sees your products at that price or less.",
    ar: "الزبون يدخّل ورقة بالماكينة ويشوف منتجاتك اللي بهالمبلغ أو أقل.",
  },
  thumbnail: "/sections/feed_note.svg",
  valid_on: ["home", "category", "about", "faq"],
  // It looks through the whole shop, not the home page's first few.
  needsFullCatalogue: true,
  schema,
  defaultProps,
  render: FeedNoteRender,
};

registerSection(definition);
export default definition;
