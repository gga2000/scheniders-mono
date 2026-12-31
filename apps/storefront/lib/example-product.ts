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
  type I18nString,
  type LookExample,
  type LocaleCode,
  type ProductReview,
} from "@scheniders/shared";
import type { Category, Product } from "@/lib/types";
import type { Product as SectionProduct } from "@scheniders/sections/types";

/** What a look's own shop knows of where a product stands: the store reads
 *  both from its products table, and its sections read them on the product. */
type Standing = Pick<SectionProduct, "bestseller_rank" | "created_at">;

/** An example with colours or sizes brings its variants along: the product
 *  page picks from them. */
export type ExampleStoreProduct = Product & Pick<SectionProduct, "variants"> & Standing;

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

type Details = NonNullable<Product["attributes"]>;

/** The detail a perfume shop writes its one-line scent under. */
const SCENT_LEAD_KEY = "scent_lead";

/** One written detail, as a shop would have filled it in on the product. */
function writtenDetail(key: string, name_i18n: I18nString, value: I18nString | undefined): Details {
  if (!value) return [];
  const def = {
    id: `${EXAMPLE_PRODUCT_ID_PREFIX}${key}`,
    key,
    kind: "text" as const,
    name_i18n,
    is_filterable: false,
    is_comparable: false,
    display_order: 0,
    category_ids: null,
  };
  return [{ kind: "text", def, value }];
}

/** The cars an example fits, or the materials it works on. */
const exampleAnswer = (e: LookExample): Details =>
  e.fits_i18n
    ? writtenDetail(CAR_FIT_KEY, { ar: "يركب على", en: "Fits", ku: "دەگونجێت لەگەڵ" }, e.fits_i18n)
    : writtenDetail(WORKS_ON_KEY, { ar: "يشتغل على", en: "Works on", ku: "کار دەکات لەسەر" }, e.works_on_i18n);

/** How a perfume smells, in one line: the detail a product question answers from. */
const exampleScent = (e: LookExample): Details =>
  writtenDetail(SCENT_LEAD_KEY, { ar: "وصف الريحة", en: "The scent in a line" }, e.scent_i18n);

/** The notes field as the perfume pack gives it to a shop. */
const NOTE_GROUPS = [
  { key: "top", label_i18n: { ar: "المقدمة", en: "Top", ku: "سەرەتا" } },
  { key: "heart", label_i18n: { ar: "القلب", en: "Heart", ku: "ناوەڕاست" } },
  { key: "base", label_i18n: { ar: "القاعدة", en: "Base", ku: "بنەما" } },
];

/** A perfume's example carries its notes the way a shop fills them in. */
function exampleNotes(e: LookExample, locale: LocaleCode): Details {
  const notes = e.notes;
  if (!notes) return [];
  return [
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
  ];
}

/** The details the example says, as the product's own. */
function exampleDetails(e: LookExample, locale: LocaleCode): Pick<Product, "attributes"> {
  const attributes = [...exampleNotes(e, locale), ...exampleAnswer(e), ...exampleScent(e)];
  return attributes.length > 0 ? { attributes } : {};
}

/** What a perfume shop writes on a product, where the example says it. */
function exampleIdentity(e: LookExample): Pick<Product, "brand" | "size_ml" | "gender"> {
  return {
    ...(e.brand ? { brand: e.brand } : {}),
    ...(e.size_ml ? { size_ml: e.size_ml } : {}),
    ...(e.gender ? { gender: e.gender } : {}),
  };
}

/** A fixed day: the reviews of an example carry no day of their own. */
const REVIEWED_AT = "2026-12-01T00:00:00.000Z";

/** What buyers wrote about an example, as the store reads a product's reviews. */
export function exampleReviews(e: LookExample, productId: string): ProductReview[] {
  return (e.reviews ?? []).map((r, i) => ({
    id: `${EXAMPLE_PRODUCT_ID_PREFIX}${e.slug}-review-${i + 1}`,
    product_id: productId,
    rating: r.rating,
    title: null,
    body: r.body,
    author_name: r.author,
    photo_urls: [],
    created_at: REVIEWED_AT,
  }));
}

/** Its place among the most ordered, its "new" mark and its rating: a look's
 *  own shop shows them. A live store never does: a shopper must not see a
 *  rank or a rating that is not the shop's. */
function exampleStanding(e: LookExample): Standing & Pick<Product, "review_count" | "avg_rating"> {
  const reviews = e.reviews ?? [];
  return {
    ...(e.rank ? { bestseller_rank: e.rank } : {}),
    ...(e.fresh ? { created_at: new Date().toISOString() } : {}),
    ...(reviews.length > 0
      ? { review_count: reviews.length, avg_rating: reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length }
      : {}),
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
    ...exampleDetails(e, locale),
    ...(e.ages ? { age_min_years: e.ages[0], age_max_years: e.ages[1] } : {}),
    ...(e.size_cm ? { dimensions: e.size_cm } : {}),
    ...exampleIdentity(e),
    ...(live ? {} : exampleStanding(e)),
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
