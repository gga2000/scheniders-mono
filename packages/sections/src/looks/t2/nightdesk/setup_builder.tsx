// =====================================================================
// Section — setup_builder
// =====================================================================
// The shopper builds a whole setup on one screen: a wall of parts (screen,
// keyboard, mouse…), each showing one product. A tap swaps it for the next
// one from the same section, a switch leaves it out, and the running total
// adds everything at once. Only products that can go straight in the cart
// are offered; the total is the plain sum of their prices. A product filed
// under no kind of its own («عروض», «وصل جديد») is a part by itself.
// =====================================================================

import { z } from "zod";
import { EXAMPLE_PRODUCT_ID_PREFIX, resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { newestFirst } from "../../../helpers/newest-first";
import { slugInLink } from "../../../helpers/slug-in-link";
import { isBuyable } from "../../../helpers/stock";
import { doorSchema } from "../doors";
import { showable } from "../kit";
import { inCategory, isReady, onceEach, shopKinds, toPartItem, type Kind } from "./parts";
import type { Part } from "./setup_builder.client";
import { SetupBuilderClient } from "./setup_builder.lazy";
import { Paint } from "../paint";
import { NIGHT_PARTS } from "./css";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  subheading_i18n: i18nStringOptional,
  /** The parts, each a category to pick from; empty = the shop's own categories, then its products. */
  items: z.array(doorSchema.omit({ image_url: true }).extend({ href: z.string().describe("category").optional() })).max(8),
  cta_label_i18n: i18nStringOptional,
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "ركّب مكتبك", en: "Build your desk", ku: "مێزەکەت ڕێکبخە" },
  subheading_i18n: { ar: "شيل اللي عندك، وخلّي اللي ناقصك", en: "Leave out what you have, keep what's missing", ku: "ئەوەی هەتە لایبە، ئەوەی پێویستتە بیهێڵەوە" },
  items: [],
  cta_label_i18n: { ar: "ضيفهم كلهم", en: "Add them all", ku: "هەموویان زیاد بکە" },
};

const toPart = ({ key, label, products }: Kind): Part => ({ key, label, options: products.slice(0, 8).map(toPartItem) });

/** Where the last row of `count` parts begins: they lie two to a row on a phone,
 *  and three on a computer once there are more than four. */
const lastRow = (count: number): number => {
  const across = count > 4 ? 3 : 2;
  return Math.floor((count - 1) / across) * across;
};

/** The shelf under the builder opens on the newest product in stock, very large. */
const topOfShelf = (products: readonly Product[]): Product | undefined => products.filter(isBuyable).sort(newestFirst)[0];

/** The part `first` belongs to stands first here, not in the row right above the shelf. */
function clearOf(first: Product | undefined, parts: Part[]): Part[] {
  const at = parts.findIndex((part) => part.options[0].id === first?.id);
  const row = lastRow(parts.length);
  return row > 0 && at >= row ? [parts[at], ...parts.slice(0, at), ...parts.slice(at + 1)] : parts;
}

export function resolveParts(props: Props, ctx: SectionRenderContext): Part[] {
  const { locale } = ctx.runtime;
  const pool = showable(ctx.products).filter(isReady);
  const first = topOfShelf(ctx.products);
  const own = (): Part[] => clearOf(first, shopKinds(pool, ctx).slice(0, 6).map(toPart));
  if (props.items.length === 0) return own();
  // The example set ends with the desk's main parts, so the shelf below can
  // open on something else: the builder reads it from the end.
  const examples = pool.length > 0 && pool.every((p) => p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX));
  const chosen = onceEach(
    props.items.map((it, i) => {
      const slug = slugInLink(it.href, "categories");
      const cat = slug ? ctx.categories.find((c) => (c.slug ?? c.id) === slug) : undefined;
      const label = resolveI18n(it.label_i18n, locale).trim() || cat?.name || "";
      return { key: `${i}`, label, products: examples ? pool.slice(-1 - i, pool.length - i) : cat ? inCategory(pool, cat.id, ctx) : [] };
    }),
  ).map(toPart);
  return chosen.length > 1 ? clearOf(first, chosen) : own();
}

function SetupBuilder({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const parts = resolveParts(props, ctx);
  if (parts.length < 2) return null;
  return (
    <>
      <Paint look="nightdesk" css={NIGHT_PARTS} />
      <SetupBuilderClient
        parts={parts}
        heading={resolveI18n(props.heading_i18n, locale)}
        sub={resolveI18n(props.subheading_i18n, locale)}
        cta={resolveI18n(props.cta_label_i18n, locale)}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "setup_builder",
  anchor: "setup",
  category: "conversion",
  name: { en: "Build a setup", ar: "ركّب المجموعة" },
  description: {
    en: "A wall of parts the shopper swaps or leaves out, with one total and one button.",
    ar: "قطع يبدّلها الزبون أو يشيلها، ويا مجموع واحد وزر واحد.",
  },
  showsWhen: { en: "Needs 2 parts, each a category with products sold without a choice of colour or size.", ar: "يحتاج قطعتين، وكل قطعة تصنيف بيه منتجات تنباع بدون اختيار لون أو قياس.", at: "categories" },
  thumbnail: "/sections/setup_builder.svg",
  // A category page holds that category's products alone: one part, no setup.
  valid_on: ["home"],
  schema,
  defaultProps,
  render: SetupBuilder,
  needsFullCatalogue: true,
};

registerSection(definition);
export default definition;
