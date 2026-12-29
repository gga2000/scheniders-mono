// =====================================================================
// One example product, as the store's pages read a product
// =====================================================================
// Shared by the examples that fill a new store (lib/example-products) and by
// the preview shops (lib/look-shops), which sell nothing else.
// =====================================================================

import {
  CAR_FIT_KEY,
  EXAMPLE_PRODUCT_ID_PREFIX,
  WORKS_ON_KEY,
  resolveI18n,
  type LookExample,
  type LocaleCode,
} from "@scheniders/shared";
import type { Category, Product } from "@/lib/types";
import type { Product as SectionProduct } from "@scheniders/sections/types";

/** An example with colours or sizes brings its variants along: the product
 *  page picks from them. */
export type ExampleStoreProduct = Product & Pick<SectionProduct, "variants">;

const WORDS = {
  /** On a live store, so nobody takes an example for a product of the shop. */
  example: { ar: "{name} · مثال", en: "{name} (example)", ku: "{name} · نموونە" },
  colour: { ar: "اللون", en: "Colour", ku: "ڕەنگ" },
  size: { ar: "المقاس", en: "Size", ku: "قەبارە" },
} satisfies Record<string, Record<LocaleCode, string>>;

function exampleName(e: LookExample, locale: LocaleCode, live: boolean): string {
  const name = resolveI18n(e.name_i18n, locale);
  return live ? WORDS.example[locale].replace("{name}", () => name) : name;
}

/** A look's example carries the colours and sizes its cards draw. */
function exampleOptions(e: LookExample, locale: LocaleCode): Pick<Product, "options" | "variant_summary"> & Pick<SectionProduct, "variants"> {
  const colours = (e.colours ?? []).map((c) => ({ label: resolveI18n(c.label_i18n, locale), hex: c.hex }));
  const photos = new Map((e.colours ?? []).map((c) => [resolveI18n(c.label_i18n, locale), c.image_url ?? null]));
  const sizes = e.sizes ?? [];
  if (colours.length === 0 && sizes.length === 0) return {};
  const colourName = WORDS.colour[locale];
  const sizeName = WORDS.size[locale];
  const rows = (colours.length ? colours.map((c) => ({ [colourName]: c.label })) : [{}]).flatMap(
    (c): Record<string, string>[] => (sizes.length ? sizes.map((s) => ({ ...c, [sizeName]: s })) : [c]),
  );
  return {
    options: [
      ...(colours.length
        ? [{ name: colourName, option_type: "color", values: colours.map((c) => c.label), values_metadata: colours }]
        : []),
      ...(sizes.length ? [{ name: sizeName, option_type: "size", values: sizes }] : []),
    ],
    variant_summary: rows.map((option_values) => ({ option_values, available: 5, image_url: photos.get(option_values[colourName]) ?? null })),
    // The product page picks from these; without them it reads as sold out.
    variants: rows.map((option_values, i) => ({
      id: `${EXAMPLE_PRODUCT_ID_PREFIX}${e.slug}-v${i + 1}`,
      product_id: `${EXAMPLE_PRODUCT_ID_PREFIX}${e.slug}`,
      name: Object.values(option_values).join(" / "),
      price: e.price,
      stock_quantity: 5,
      reserved_quantity: 0,
      sku: null,
      option_values,
      image_url: photos.get(option_values[colourName]) ?? null,
    })),
  };
}

/** The cars an example fits, the materials it works on, or what it is made of, as the details a shop would have filled in. */
function exampleDetails(e: LookExample): Pick<Product, "attributes"> {
  const details = [
    ...(e.fits_i18n ? [{ key: CAR_FIT_KEY, name_i18n: { ar: "يركب على", en: "Fits", ku: "دەگونجێت لەگەڵ" }, value_i18n: e.fits_i18n }] : []),
    ...(e.works_on_i18n ? [{ key: WORKS_ON_KEY, name_i18n: { ar: "يشتغل على", en: "Works on", ku: "کار دەکات لەسەر" }, value_i18n: e.works_on_i18n }] : []),
    ...(e.details ?? []),
  ];
  if (details.length === 0) return {};
  return {
    attributes: details.map(({ key, name_i18n, value_i18n }, i) => ({
      kind: "text",
      def: {
        id: `${EXAMPLE_PRODUCT_ID_PREFIX}${key}`,
        key,
        kind: "text",
        name_i18n,
        is_filterable: false,
        is_comparable: false,
        display_order: i,
        category_ids: null,
      },
      value: value_i18n,
    })),
  };
}

/** The notes field as the perfume pack gives it to a shop. */
const NOTE_GROUPS = [
  { key: "top", label_i18n: { ar: "المقدمة", en: "Top", ku: "سەرەتا" } },
  { key: "heart", label_i18n: { ar: "القلب", en: "Heart", ku: "ناوەڕاست" } },
  { key: "base", label_i18n: { ar: "القاعدة", en: "Base", ku: "بنەما" } },
];

/** A perfume's example carries its notes the way a shop fills them in. */
function exampleNotes(e: LookExample, locale: LocaleCode): Pick<Product, "attributes"> {
  const notes = e.notes;
  if (!notes) return {};
  return {
    attributes: [
      {
        kind: "group_list",
        def: {
          id: `${EXAMPLE_PRODUCT_ID_PREFIX}notes`,
          key: "notes",
          kind: "group_list",
          name_i18n: { ar: "المكوّنات", en: "Notes", ku: "پێکهاتەکان" },
          group_keys: NOTE_GROUPS,
          is_filterable: false,
          is_comparable: false,
          display_order: 6,
          category_ids: null,
        },
        value: Object.fromEntries(NOTE_GROUPS.map((g, i) => [g.key, (notes[i] ?? []).map((n) => resolveI18n(n, locale))])),
      },
    ],
  };
}

export interface ExampleOptions {
  live: boolean;
  /** The store's own. */
  categories: Pick<Category, "id" | "slug">[];
}

export function exampleProduct(
  e: LookExample,
  tenantId: string,
  locale: LocaleCode,
  order: number,
  { live, categories }: ExampleOptions,
): ExampleStoreProduct {
  return {
    id: `${EXAMPLE_PRODUCT_ID_PREFIX}${e.slug}`,
    tenant_id: tenantId,
    name: exampleName(e, locale, live),
    slug: e.slug,
    description: resolveI18n(e.description_i18n, locale),
    price: e.price,
    // A shopper must never see a sale that is not there.
    compare_at_price: live ? null : (e.compare_at_price ?? null),
    image_url: e.image_url,
    gallery_urls: e.gallery_urls ?? [],
    ...exampleOptions(e, locale),
    ...exampleNotes(e, locale),
    ...(e.ages ? { age_min_years: e.ages[0], age_max_years: e.ages[1] } : {}),
    ...(e.size_cm ? { dimensions: e.size_cm } : {}),
    ...exampleDetails(e),
    feature_cards: e.features.map((f) => ({
      title: resolveI18n(f.title_i18n, locale),
      body: resolveI18n(f.body_i18n, locale),
      ...(f.image_url ? { image_url: f.image_url } : {}),
    })),
    stock_quantity: 20,
    reserved_quantity: 0,
    sku: null,
    is_archived: false,
    is_visible: true,
    display_order: 10_000 + order,
    category_id: categories.find((c) => c.slug === e.category)?.id ?? null,
    gift_addon: false,
    occasions: [],
    // Live: no quick add; the card leads to the product's page instead.
    ...(live || e.colours?.length || e.sizes?.length ? { sold_by_variant: true } : {}),
  };
}

/** The biggest discount among the examples, worked out as the live store
 *  works out its own (getMaxDiscountPercent), for the hero's «خصم لحد» badge. */
export function exampleMaxDiscount(products: readonly Product[]): number | null {
  let best: number | null = null;
  for (const p of products) {
    const compareAt = p.compare_at_price ?? 0;
    if (!(p.price > 0) || !(compareAt > p.price)) continue;
    const pct = Math.round(((compareAt - p.price) / compareAt) * 100);
    if (best === null || pct > best) best = pct;
  }
  return best;
}
