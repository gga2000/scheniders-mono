// =====================================================================
// Example products that fill a new store until it has its own
// =====================================================================
// A store started from a template (config.template set) shows example
// products for its kind of shop until it has EXAMPLE_TOP_UP of its own: in
// the editor preview as they are, and on the live store marked «مثال», with
// no discount and no way to buy them (the card sends the shopper to the
// product's page, which says it is an example). They match no stored
// product, so no order can be placed for one, and they stay out of
// structured data and the sitemap. A look's example that names one of its
// starter categories stands in it, in a store that still has that category.
// =====================================================================

import {
  CAR_FIT_KEY,
  EXAMPLE_PRODUCT_ID_PREFIX,
  exampleProductsFor,
  lookExamplesFor,
  type LookExample,
  type I18nString,
  type LocaleCode,
  type StoreConfigV2,
} from "@scheniders/shared";
import { listCategories, storeProductCount } from "@/lib/queries";
import type { Category, Product } from "@/lib/types";
import type { SectionRenderContext } from "@scheniders/sections";
import type { Product as SectionProduct } from "@scheniders/sections/types";

type CategoryCovers = NonNullable<SectionRenderContext["category_covers"]>;

/** Examples fill the store up to this many products. */
export const EXAMPLE_TOP_UP = 4;

function pick(s: I18nString, locale: LocaleCode): string {
  return (locale === "ar" || locale === "ku" ? s.ar : s.en) ?? s.ar ?? s.en ?? "";
}

function exampleName(e: LookExample, locale: LocaleCode, live: boolean): string {
  const name = pick(e.name_i18n, locale);
  if (!live) return name;
  return locale === "en" ? `${name} (example)` : `${name} · مثال`;
}

/** A look's example carries the colours and sizes its cards draw. */
function exampleOptions(e: LookExample, locale: LocaleCode): Pick<Product, "options" | "variant_summary"> & Pick<SectionProduct, "variants"> {
  const colours = (e.colours ?? []).map((c) => ({ label: pick(c.label_i18n, locale), hex: c.hex }));
  const sizes = e.sizes ?? [];
  if (colours.length === 0 && sizes.length === 0) return {};
  const colourName = locale === "en" ? "Colour" : "اللون";
  const sizeName = locale === "en" ? "Size" : "المقاس";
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
    variant_summary: rows.map((option_values) => ({ option_values, available: 5, image_url: null })),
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
      image_url: null,
    })),
  };
}

/** The cars an example fits, as the detail a shop would have filled in. */
function exampleCars(e: LookExample): Pick<Product, "attributes"> {
  if (!e.fits_i18n) return {};
  const def = {
    id: `${EXAMPLE_PRODUCT_ID_PREFIX}${CAR_FIT_KEY}`,
    key: CAR_FIT_KEY,
    kind: "text" as const,
    name_i18n: { ar: "يركب على", en: "Fits" },
    is_filterable: false,
    is_comparable: false,
    display_order: 0,
    category_ids: null,
  };
  return { attributes: [{ kind: "text", def, value: e.fits_i18n }] };
}

/** The notes field as the perfume pack gives it to a shop. */
const NOTE_GROUPS = [
  { key: "top", label_i18n: { ar: "المقدمة", en: "Top" } },
  { key: "heart", label_i18n: { ar: "القلب", en: "Heart" } },
  { key: "base", label_i18n: { ar: "القاعدة", en: "Base" } },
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
          name_i18n: { ar: "المكوّنات", en: "Notes" },
          group_keys: NOTE_GROUPS,
          is_filterable: false,
          is_comparable: false,
          display_order: 6,
          category_ids: null,
        },
        value: Object.fromEntries(NOTE_GROUPS.map((g, i) => [g.key, (notes[i] ?? []).map((n) => pick(n, locale))])),
      },
    ],
  };
}

interface ExampleOptions {
  live: boolean;
  /** The store's own. */
  categories: Pick<Category, "id" | "slug">[];
}

function toProduct(e: LookExample, tenantId: string, locale: LocaleCode, order: number, { live, categories }: ExampleOptions): Product {
  return {
    id: `${EXAMPLE_PRODUCT_ID_PREFIX}${e.slug}`,
    tenant_id: tenantId,
    name: exampleName(e, locale, live),
    slug: e.slug,
    description: pick(e.description_i18n, locale),
    price: e.price,
    // A shopper must never see a sale that is not there.
    compare_at_price: live ? null : (e.compare_at_price ?? null),
    image_url: e.image_url,
    gallery_urls: e.gallery_urls ?? [],
    ...exampleOptions(e, locale),
    ...exampleNotes(e, locale),
    ...(e.ages ? { age_min_years: e.ages[0], age_max_years: e.ages[1] } : {}),
    ...(e.size_cm ? { dimensions: e.size_cm } : {}),
    ...exampleCars(e),
    feature_cards: e.features.map((f) => ({
      title: pick(f.title_i18n, locale),
      body: pick(f.body_i18n, locale),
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

/** All the examples for a kind of shop, in a language. A template with its
 *  own set (`lookExamplesFor`) shows that instead of its trade's four. */
export function exampleProducts(
  packId: string | undefined,
  tenantId: string,
  locale: LocaleCode,
  opts: ExampleOptions & { templateId?: string },
): Product[] {
  const own = lookExamplesFor(opts.templateId);
  const list: LookExample[] = own.length > 0 ? own : exampleProductsFor(packId);
  return list.map((e, i) => toProduct(e, tenantId, locale, i, opts));
}

/** Whether a product is one of the examples. */
export function isExampleProduct(p: Pick<Product, "id">): boolean {
  return p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX);
}

/**
 * The examples a store shows beside its own `ownCount` products: enough to
 * reach EXAMPLE_TOP_UP (or a look's whole set), none once it has that many
 * of its own, and none for a store not started from a template
 * (an older store, or Scheniders' own).
 */
export function examplesToShow(
  cfg: Pick<StoreConfigV2, "template"> | null | undefined,
  ownCount: number,
  tenantId: string,
  locale: LocaleCode,
  opts: ExampleOptions,
): Product[] {
  if (!cfg?.template) return [];
  if (ownCount >= EXAMPLE_TOP_UP) return [];
  const all = exampleProducts(cfg.template.pack_id, tenantId, locale, { ...opts, templateId: cfg.template.direction_id });
  return all.slice(0, Math.max(EXAMPLE_TOP_UP, all.length) - ownCount);
}

/** The live store's examples for this tenant right now (see examplesToShow). */
export async function liveStoreExamples(
  tenant: { id: string; store_config_v2?: Pick<StoreConfigV2, "template" | "default_locale"> | null },
): Promise<Product[]> {
  const cfg = tenant.store_config_v2;
  if (!cfg?.template) return [];
  const count = await storeProductCount(tenant.id);
  if (count >= EXAMPLE_TOP_UP) return [];
  const categories = await listCategories(tenant.id);
  return examplesToShow(cfg, count, tenant.id, cfg.default_locale ?? "ar", { live: true, categories });
}

/** Which products each category holds, with the examples standing in it: an
 *  example has no row in the placement table the list is read from. */
export function placeExamples(placed: Record<string, string[]>, examples: readonly Product[]): Record<string, string[]> {
  const all = { ...placed };
  for (const { id, category_id } of examples) {
    if (category_id) all[category_id] = [...(all[category_id] ?? []), id];
  }
  return all;
}

/** The same for what the menu says of each category. */
export function coverExamples(covers: CategoryCovers, examples: readonly Product[]): CategoryCovers {
  const all = { ...covers };
  for (const { category_id, image_url } of examples) {
    if (!category_id) continue;
    const { count, image } = all[category_id] ?? { count: 0, image: null };
    all[category_id] = { count: count + 1, image: image ?? image_url };
  }
  return all;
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
