// =====================================================================
// Section — spine_shelf
// =====================================================================
// The shop's products as the spines of books on one long shelf. Tapping a
// spine pulls it out: its photo faces the shopper and its name, price and
// page button stand under the shelf. Everything on it is the shop's own.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { liveProducts, toTile } from "../shell/product-tile";
import { SpineShelfClient } from "./spine-shelf.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  subheading_i18n: i18nStringOptional,
  /** How many products stand on the shelf. */
  limit: z.number().int().min(3).max(16),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "اسحب اللي يعجبك", en: "Pull one off the shelf", ku: "ئەوەی دڵت دەیخوازێت دەربهێنە" },
  subheading_i18n: undefined,
  limit: 10,
};

function SpineShelfRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const books = liveProducts(ctx.products)
    .map(toTile)
    .filter((t) => t.image)
    .slice(0, props.limit);
  if (books.length === 0) return null;
  return (
    <SpineShelfClient
      heading={resolveI18n(props.heading_i18n, locale)}
      line={resolveI18n(props.subheading_i18n, locale)}
      books={books}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "spine_shelf",
  category: "hero",
  name: { en: "Book spines", ar: "رف كتب" },
  description: {
    en: "Products stand on a shelf like book spines; tapping one pulls it out with its photo, name and price.",
    ar: "المنتجات واگفة على رف مثل كعوب الكتب، والزبون يضغط على وحدة وتطلع صورتها واسمها وسعرها.",
  },
  thumbnail: "/sections/spine_shelf.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: SpineShelfRender,
};

registerSection(definition);
export default definition;
