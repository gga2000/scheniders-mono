// =====================================================================
// Section — pegboard_hero
// =====================================================================
// The shop's own tools on a steel wall, each over its painted place: they go
// home one after another when the page opens, the first one hangs half off its
// place, and a tap takes one into the hand (tool_wall.client.tsx). One line
// stands over the wall, and one button.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import type { Product } from "../../../types";
import { fillsBox, flow, productHref, showable } from "../kit";
import { Paint } from "../paint";
import { TOOL_WALL, WORKSHOP_PARTS } from "./css";
import type { WallTool } from "./tool_wall.client";
import { ToolWall } from "./tool_wall.lazy";
import { heldTool, TOOLS, type Spot } from "./tools";

const MOST = 5;

const schema = z.object({
  headline_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
  /** The tools on the board; empty = the shop's newest. */
  product_ids: z.array(z.string()).max(MOST),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "كل عدّة ومكانها", en: "Every tool in its place", ku: "هەر ئامرازێک لە شوێنی خۆی" },
  sub_i18n: undefined,
  cta_label_i18n: { ar: "شوف العدّة", en: "See the tools", ku: "ئامرازەکان ببینە" },
  cta_href: "/products",
  product_ids: [],
};

/** Any other tools hang side by side and never over one another: one to five
 *  of them, by how many there are. */
const SIDE_BY_SIDE: readonly (readonly Spot[])[] = [
  [[14, 6, 72]],
  [[50.5, 14, 47], [1.5, 24, 47]],
  [[41, 3, 56], [2, 6, 35], [2, 53, 35]],
  [[41, 1.5, 51], [3, 4, 34], [55, 60, 34], [1, 50, 38.5]],
  [[38, 1, 47], [2, 4, 32], [62, 55, 33], [2, 47, 32], [36, 57, 23]],
];

const spotOf = (p: Product): Spot | undefined => heldTool(p.image_url)?.spot;
/** The drill hangs first, and beside it what shows best at a phone's edge. */
const SPOTS = Object.values(TOOLS).map((tool) => tool.spot);

/** The merchant's picks, or the shop's newest. A shop that still sells nothing
 *  but our examples shows the five that were drawn to hang together. */
function toolsOf(props: Props, ctx: SectionRenderContext): Product[] {
  const chosen = showable(pickedProducts(props.product_ids, ctx));
  if (chosen.length > 0) return chosen.slice(0, MOST);
  const all = showable(ctx.products);
  const together = all.every((p) => heldTool(p.image_url)) ? all.filter(spotOf).sort((a, b) => SPOTS.indexOf(spotOf(a)) - SPOTS.indexOf(spotOf(b))) : [];
  return together.length === MOST ? together : all.slice(0, MOST);
}

/** Where they hang on a computer's wall. */
function spotsOf(tools: Product[]): readonly Spot[] {
  const own = new Set(tools.map(spotOf).filter((spot) => spot !== undefined));
  return own.size === MOST ? [...own] : (SIDE_BY_SIDE[tools.length - 1] ?? []);
}

function PegboardHero({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const products = toolsOf(props, ctx);
  const tools = products.flatMap((p): WallTool[] => (p.image_url ? [{ id: p.id, name: cardName(p), href: productHref(p), src: p.image_url, price: p.price }] : []));
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  if (tools.length === 0 && !headline) return null;
  const sub = resolveI18n(props.sub_i18n, locale).trim();
  const cta = { label: resolveI18n(props.cta_label_i18n, locale).trim(), href: props.cta_href || "/products" };
  return (
    <section className={cn("ws-open relative overflow-x-clip bg-bk-surface", readsRtl(locale) ? "[--way:-1]" : "[--way:1]", sub && "[--more:52px]", flow(locale))}>
      <Paint look="workshop" css={WORKSHOP_PARTS} />
      <Paint look="workshop-wall" css={TOOL_WALL} />
      <div className={cn("ws-room", tools.length === 0 && "ws-bare")}>
        <div className="ws-say">
          {headline && (
            <h1 data-i18n-field="headline_i18n" className="ws-line text-balance font-bk-display font-black text-bk-ink" style={fillsBox(headline, locale, 1.06, 1.3)}>
              {headline}
            </h1>
          )}
          {sub && (
            <p data-i18n-field="sub_i18n" className="mt-2 max-w-md font-bk-body text-[17px] font-medium leading-relaxed text-bk-ink lg:text-[20px]">
              {sub}
            </p>
          )}
        </div>
        <ToolWall tools={tools} spots={spotsOf(products)} cta={cta} locale={locale} />
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "pegboard_hero",
  category: "hero",
  name: { en: "Tools on a pegboard", ar: "العدّة معلّقة على اللوح" },
  description: {
    en: "Five of your products on a steel tool wall. A tap takes one off and shows its name and price, a second tap opens it.",
    ar: "خمس منتجات من متجرك معلّقة على حايط العدّة. ضغطة تشيل وحدة وتطلع اسمها وسعرها، وضغطة ثانية تفتحها.",
  },
  showsWhen: { en: "Needs a product with a photo, or a headline.", ar: "يحتاج منتج عليه صورة، أو جملة.", at: "products" },
  thumbnail: "/sections/pegboard_hero.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: PegboardHero,
};

registerSection(definition);
export default definition;
