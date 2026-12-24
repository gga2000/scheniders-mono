// =====================================================================
// Section — size_lanes  (the Track look's opening)
// =====================================================================
// The shop as a running track seen from above. Every lane is a real size,
// its number painted at the start line and the products a shopper can order
// in that size lined up along it, swiped sideways. Tapping a number takes
// the lane: it opens tall with bigger photos, names, prices and an add
// button in that size, the other lanes narrow to stripes, and the size is
// remembered on this device. No sizes: the lanes are the categories. One to
// three products: a lane each, always open.
//
// Which lanes show, and what stands in them, comes from live stock
// (lanes.ts); a size with nothing left has no lane.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { formatPrice } from "../../../helpers/format";
import { cardName } from "../../../helpers/product-name";
import { unitsLeft } from "../../../helpers/stock";
import { productAxes } from "../../../helpers/variant-axes";
import { buildLanes } from "./lanes";
import type { LaneProduct, LaneRow } from "./size_lanes.client";
import { SizeLanesClient } from "./size_lanes.lazy";
import { trackString } from "./strings";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  /** The line of promises under the lanes. */
  note_i18n: i18nStringOptional,
  /** Lanes drawn before «مقاسات أكثر». */
  lanes_first: z.number().int().min(4).max(6),
  /** Products lined up in one lane. */
  per_lane: z.number().int().min(3).max(12),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "مقاسك هو خطّك", en: "Your size is your lane", ku: "قەبارەکەت هێڵی تۆیە" },
  sub_i18n: { ar: "اضغط على رقمك وشوف المتوفر بيه.", en: "Tap your number to see what's in stock.", ku: "ژمارەکەت دابگرە و بزانە چی بەردەستە." },
  note_i18n: {
    ar: "الدفع عند الاستلام، وتوصيل لكل المحافظات.",
    en: "Cash on delivery, to every governorate.",
    ku: "پارەدان لە کاتی وەرگرتن، گەیاندن بۆ هەموو پارێزگاکان.",
  },
  lanes_first: 5,
  per_lane: 8,
};

/** The variants of `product` in `size` that can be ordered: one goes
 *  straight to the cart, more than one means a colour is still to pick. */
function inSize(product: Product, size: string): { id: string; name: string | null; price: number; image: string | null }[] {
  const axis = productAxes(product).size?.name;
  if (!axis) return [];
  if (product.variants?.length) {
    return product.variants
      .filter((v) => v.option_values?.[axis] === size && (v.stock_quantity ?? 0) - (v.reserved_quantity ?? 0) > 0)
      .map((v) => ({ id: v.id, name: v.name, price: v.price ?? product.price, image: v.image_url ?? null }));
  }
  return (product.variant_summary ?? []).flatMap((v) =>
    v.id && v.available > 0 && v.option_values?.[axis] === size
      ? [{ id: v.id, name: v.name ?? null, price: v.price ?? product.price, image: v.image_url }]
      : [],
  );
}

function laneProduct(product: Product, size: string | null, ctx: SectionRenderContext): LaneProduct {
  const locale = ctx.runtime.locale;
  const axes = productAxes(product);
  const fits = size ? inSize(product, size) : [];
  const one = fits.length === 1 ? fits[0] : null;
  const byVariant = product.sold_by_variant === true || axes.size !== null || axes.colour !== null;
  const price = one?.price ?? product.price;
  const line =
    one || (!byVariant && unitsLeft(product) > 0)
      ? {
          product_id: product.id,
          variant_id: one?.id ?? null,
          name: product.name,
          variant_name: one?.name ?? null,
          price,
          quantity: 1,
          image_url: one?.image ?? product.image_url ?? null,
          base_price: price,
          ...(product.price_tiers ? { price_tiers: product.price_tiers } : {}),
        }
      : null;
  return {
    id: product.id,
    href: `/products/${encodeURIComponent(product.slug ?? product.id)}`,
    name: cardName(product),
    price: formatPrice(price, locale),
    image: product.image_url ?? null,
    line,
    // What is left to pick on the product's own page.
    pick: line ? null : size || axes.size === null ? "colour" : "size",
    sizes: size ? [] : (axes.size?.values ?? []).map((s) => ({ label: s.label, available: s.available })),
  };
}

function SizeLanes({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const { mode, lanes, first } = buildLanes(ctx.products, ctx.categories, ctx.category_product_ids, props.lanes_first);
  if (lanes.length === 0) return null;
  // «مقاسك هو خطّك» is only true where the lanes are sizes. Until the merchant
  // writes a line of their own, a shop without them gets one that holds.
  const written = resolveI18n(props.heading_i18n, locale).trim();
  const heading = mode !== "sizes" && written === resolveI18n(defaultProps.heading_i18n, locale) ? trackString("pick_lane", locale) : written;
  const rows: LaneRow[] = lanes.map((l) => ({
    key: l.key,
    label: l.label,
    count: l.products.length,
    products: l.products.slice(0, props.per_lane).map((p) => laneProduct(p, mode === "sizes" ? l.label : null, ctx)),
  }));
  return (
    <SizeLanesClient
      tenantId={ctx.tenant.id}
      locale={locale}
      mode={mode}
      lanes={rows}
      first={first}
      heading={heading}
      sub={mode === "sizes" ? resolveI18n(props.sub_i18n, locale).trim() : ""}
      note={resolveI18n(props.note_i18n, locale).trim()}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "size_lanes",
  category: "hero",
  name: { en: "Size lanes", ar: "خطوط المقاسات" },
  description: {
    en: "A running track where every lane is a size: tap your number and shop what's in stock in it.",
    ar: "مضمار كل خط بيه مقاس: الزبون يضغط على رقمه ويطلب من المتوفر بيه.",
  },
  thumbnail: "/sections/size_lanes.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: SizeLanes,
};

registerSection(definition);
export default definition;
