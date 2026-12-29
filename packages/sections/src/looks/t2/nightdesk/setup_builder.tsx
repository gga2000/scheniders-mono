// =====================================================================
// Section — setup_builder
// =====================================================================
// The shopper builds a whole setup on one screen: a wall of parts (screen,
// keyboard, mouse…), each showing one product. A tap swaps it for the next
// one from the same section, a switch leaves it out, and the running total
// adds everything at once. Only products that can go straight in the cart
// are offered; the total is the plain sum of their prices.
// =====================================================================

import { z } from "zod";
import { EXAMPLE_PRODUCT_ID_PREFIX, resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { cardName } from "../../../helpers/product-name";
import { slugInLink } from "../../../helpers/slug-in-link";
import { doorSchema } from "../doors";
import { cardFacts, showable, toAddItem } from "../kit";
import type { Part } from "./setup_builder.client";
import { SetupBuilderClient } from "./setup_builder.lazy";
import { Paint } from "../paint";
import { NIGHT_PARTS } from "./css";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  subheading_i18n: i18nStringOptional,
  /** The parts, each a category to pick from; empty = the shop's own categories. */
  items: z.array(doorSchema.omit({ image_url: true }).extend({ href: z.string().describe("category").optional() })).max(8),
  cta_label_i18n: i18nStringOptional,
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "ركّب مكتبك", en: "Build your desk", ku: "مێزەکەت ڕێکبخە" },
  subheading_i18n: { ar: "شيل اللي عندك، وبدّل اللي ما يعجبك", en: "Leave out what you have, swap what you don't like", ku: "ئەوەی هەتە لایبە، ئەوەی بەدڵت نییە بیگۆڕە" },
  items: [],
  cta_label_i18n: { ar: "ضيفهم كلهم", en: "Add them all", ku: "هەموویان زیاد بکە" },
};

const ready = (p: Product) => !cardFacts(p).needsChoice;

export function resolveParts(props: Props, ctx: SectionRenderContext): Part[] {
  const { locale } = ctx.runtime;
  const pool = showable(ctx.products).filter(ready);
  const members = ctx.category_product_ids ?? {};
  const inCategory = (id: string) => pool.filter((p) => p.category_id === id || members[id]?.includes(p.id));
  const part = (key: string, label: string, options: Product[]): Part[] =>
    label && options.length > 0
      ? [{ key, label, options: options.slice(0, 8).map((p) => ({ ...toAddItem(p), title: cardName(p) })) }]
      : [];
  const own = () => ctx.categories.flatMap((c) => part(c.id, c.name, inCategory(c.id))).slice(0, 6);
  if (props.items.length === 0) return own();
  // The example set ends with the desk's main parts, so the shelf below can
  // open on something else: the builder reads it from the end.
  const examples = pool.length > 0 && pool.every((p) => p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX));
  const parts = props.items.flatMap((it, i) => {
    const slug = slugInLink(it.href, "categories");
    const cat = slug ? ctx.categories.find((c) => (c.slug ?? c.id) === slug) : undefined;
    const label = resolveI18n(it.label_i18n, locale).trim() || cat?.name || "";
    return part(`${i}`, label, examples ? pool.slice(-1 - i, pool.length - i) : cat ? inCategory(cat.id) : []);
  });
  return parts.length > 1 ? parts : own();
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
