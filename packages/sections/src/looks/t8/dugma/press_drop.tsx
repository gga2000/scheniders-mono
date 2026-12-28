// =====================================================================
// Section — press_drop
// =====================================================================
// «اضغط ويطيح»: a vending machine that holds the shop's own products. The
// shopper presses a button, the box is pushed forward, tips over and falls
// into the tray, and there it lies with its name, its price and the way to
// have it. The next product moves up into the empty place.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { chooseProducts, slim } from "../../t3/shared";
import { PressDropClient } from "./press_drop.lazy";

const MOST = 24;

const schema = z.object({
  /** On the machine's lit sign: two or three words. */
  heading_i18n: i18nStringSchema,
  /** On its small screen while nobody presses. */
  screen_i18n: i18nStringOptional,
  /** Empty means the shop's best sellers. */
  product_ids: z.array(z.string()).max(MOST),
  button_label_i18n: i18nStringOptional,
  button_href: z.string().optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "اضغط ويطيح", en: "Press. It drops", ku: "دایبگرە، دەکەوێت" },
  screen_i18n: { ar: "اضغط دكمة", en: "Press a button", ku: "دوگمەیەک دابگرە" },
  product_ids: [],
  button_label_i18n: { ar: "شوف كل شي عدنا", en: "See everything", ku: "هەمووی ببینە" },
  button_href: "/products",
};

function PressDropRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const products = chooseProducts(props.product_ids, ctx, MOST).filter((p) => p.image_url).map(slim);
  return (
    <PressDropClient
      // Other products picked in the editor: the machine is filled anew.
      key={products.map((p) => p.id).join()}
      heading={resolveI18n(props.heading_i18n, locale)}
      screen={resolveI18n(props.screen_i18n, locale)}
      products={products}
      button={props.button_href ? { label: resolveI18n(props.button_label_i18n, locale), href: props.button_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "press_drop",
  category: "hero",
  name: { en: "Press and it drops", ar: "اضغط ويطيح" },
  description: {
    en: "A vending machine with your own products in it. The shopper presses a button and the product falls into the tray with its price.",
    ar: "ماكينة بيع بيها منتجاتك. الزبون يضغط دكمة والمنتج يطيح جوه ويا سعره.",
  },
  thumbnail: "/sections/press_drop.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: PressDropRender,
};

registerSection(definition);
export default definition;
