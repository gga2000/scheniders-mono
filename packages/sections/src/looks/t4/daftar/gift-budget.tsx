// =====================================================================
// Section — gift_budget
// =====================================================================
// «هدية بكم؟»: the shopper says what they want to spend and the shop puts a
// gift together from its own products, as close to that as it can come and
// never over it. Another idea is one tap away, and one button takes it all.
// Only things that can go in the cart from here are offered.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isBoxProduct } from "../../../helpers/box";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { liveProducts, toTile } from "../shell/product-tile";
import { GiftBudgetClient } from "./gift-budget.lazy";
import { GIFT_BUDGET_CSS } from "./gift-budget.styles";

/** Products sent to the browser to choose from. */
const MOST = 60;
/** Fewer than this and there is nothing to choose between. */
const FEWEST = 3;

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** Where the slider starts, in dinars. */
  start_budget: z.number().int().min(1000).max(5_000_000),
  /** What the gift stands on. */
  image_url: z.string().describe("image"),
  wide_image_url: z.string().describe("image"),
});

export type Props = z.infer<typeof schema>;

const photo = (name: string) => `/example-products/looks/t4_daftar/${name}.webp`;

const defaultProps: Props = {
  heading_i18n: { ar: "هدية بكم؟", en: "A gift for how much?", ku: "دیاری بە چەند؟" },
  start_budget: 25000,
  image_url: photo("gift-paper"),
  wide_image_url: photo("gift-paper-wide"),
};

function GiftBudgetRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const items = liveProducts(ctx.products)
    .filter((p) => !isBoxProduct(p))
    .map(toTile)
    .filter((t) => t.left > 0 && !t.byVariant && t.price > 0)
    .slice(0, MOST);
  if (items.length < FEWEST) return null;
  return (
    <section className={cn("t4gb", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="gift-budget" css={GIFT_BUDGET_CSS} />
      {props.image_url && (
        <div className="t4gb-paper">
          <Photo src={props.image_url} alt="" sizes="(max-width: 899px) 100vw, 1px" className="t4gb-tall object-cover" />
          <Photo src={props.wide_image_url || props.image_url} alt="" sizes="(max-width: 899px) 1px, 100vw" className="t4gb-wide object-cover" />
        </div>
      )}
      <GiftBudgetClient heading={resolveI18n(props.heading_i18n, locale)} items={items} start={props.start_budget} locale={locale} />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "gift_budget",
  category: "products",
  name: { en: "A gift for how much?", ar: "هدية بكم؟" },
  description: {
    en: "The shopper slides to a budget and gets a gift of one to three products that fits it, added in one tap.",
    ar: "الزبون يحدد المبلغ، ويطلعله اقتراح هدية من منتج لثلاث منتجات يناسب فلوسه، ويضيفها بضغطة وحدة.",
  },
  showsWhen: { en: "Needs 3 products in stock, sold without a choice of colour or size.", ar: "يحتاج 3 منتجات متوفرة، تنباع بدون اختيار لون أو قياس.", at: "products" },
  thumbnail: "/sections/gift_budget.svg",
  valid_on: ["home", "product"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: GiftBudgetRender,
};

registerSection(definition);
export default definition;
