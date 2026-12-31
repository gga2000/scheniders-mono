// Every store section, drawn filled in: the shop, the page and the records each
// one needs to show something. Shared by the tests that walk over all of them.
//
// A new section or layout is drawn by itself (see `_filled-props.ts`). If it
// renders nothing, add the store data it needs to `ctx`, `PAGES` or `RECORDS`.

import type { ComponentType } from "react";
import { afterEach, beforeEach, vi } from "vitest";
import { act, cleanup } from "@testing-library/react";
import type { Category, StoreConfigV2 } from "@scheniders/shared";
import { resolveProductAttributes } from "@scheniders/shared/product-attribute";
import { BASELINE_REVIEWS, fixtureTenant, plainProduct, productRuntime, variantProduct } from "./_pdp-fixtures";
import { SCENT_DEFS, SCENT_VALUES } from "./_pdp-scent-fixtures";
import { IRAQ_CART } from "./_cart-checkout-fixtures";
import { mountInStore, withCart } from "./_cart-checkout-test-utils";
import { filledExamples } from "./_filled-props";
import type { AnySectionDefinition, SectionRenderContext } from "./_types";
import type { Product } from "./types";
import { useCart } from "./helpers/cart-store";

const steps = ["how_to_am", "how_to_pm"].map((key, i) => ({
  def: { id: `a0000000-0000-4000-8000-00000000000${i}`, key, kind: "text", name_i18n: { ar: key }, is_filterable: false, is_comparable: false, display_order: 9 },
  row: {
    product_id: variantProduct.id,
    attribute_def_id: `a0000000-0000-4000-8000-00000000000${i}`,
    value: { ar: "اغسلي وجهج\nحطي قطرتين" },
  },
}));

const product: Product = {
  ...variantProduct,
  slug: "wayfer",
  category_id: "c1",
  dimensions: { width_cm: 60, height_cm: 90, depth_cm: 40 },
  age_min_years: 3,
  age_max_years: 6,
  attributes: resolveProductAttributes(
    [...SCENT_DEFS, ...steps.map((s) => s.def)],
    [...SCENT_VALUES, ...steps.map((s) => s.row)],
  ),
};
const extra: Product = { ...plainProduct, slug: "plain", category_id: "c1" };
const box: Product = { ...plainProduct, id: "box", slug: "box", name: "علبة 9 قطع", box_slots: 9, box_category_id: "c1" };
const service: Product = {
  ...plainProduct,
  id: "hair",
  slug: "hair",
  name: "قص وتصفيف",
  product_type: "service",
  booking_enabled: true,
  duration_minutes: 60,
};

const WEEK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const storeConfig: Pick<StoreConfigV2, "commerce" | "enabled_locales"> = {
  enabled_locales: ["ar", "en"],
  commerce: {
    bundles: [{ id: "b1", name: { ar: "مجموعة" }, product_ids: [plainProduct.id, variantProduct.id], kind: "percent", value: 10, enabled: true }],
    free_gift: { enabled: true, product_id: plainProduct.id, threshold_iqd: 90000 },
    delivery_schedule: { enabled: true, windows: [{ id: "eve", days: [...WEEK], from: "17:00", to: "20:00" }] },
    booking: { hours: Object.fromEntries(WEEK.map((d) => [d, { open: "10:00", close: "20:00" }])) },
  },
};

const category: Category = { id: "c1", name: "عطور", slug: "perfume", name_ar: null, name_en: null, display_order: 0, is_visible: true, image_url: "https://cdn.example.com/c.jpg" } as Category;

const ctx: SectionRenderContext = {
  tenant: { ...fixtureTenant, store_config_v2: storeConfig },
  runtime: productRuntime,
  products: [product, extra, { ...extra, id: "33333333-3333-4333-8333-333333333333", slug: "second" }, box, service],
  categories: [category],
  category_product_ids: { c1: [product.id, extra.id] },
  product: { ...product, reviews: BASELINE_REVIEWS } as Product,
  public_stats: { completed_orders: 900, customers: 500, governorates_served: 18 },
  max_discount_percent: 20,
  finding: {
    ads: [product, extra],
    seen: [extra],
    questions: [{ id: "q1", question: "شكد يثبت؟", answer: "من 6 إلى 8 ساعات." }],
  },
  articles: [{ id: "a1", slug: "guide", title: { ar: "دليل العطور" }, excerpt: { ar: "شلون تختار" }, cover_url: "https://cdn.example.com/a.jpg" }],
};

/** The link names of the device shop's two categories. */
const SHELVES = ["perfume", "screens"];

/** A shop of devices: written specs, real sizes and two categories, for the sections that compare or pick between them. */
const devices: Product[] = [0, 1, 2, 3].map((i) => ({
  ...plainProduct,
  id: `device-${i}`,
  slug: `device-${i}`,
  name: `جهاز ${i + 1}`,
  category_id: i % 2 ? "c2" : "c1",
  dimensions: { width_cm: 40 + i * 10, height_cm: 60 + i * 20, depth_cm: 50 },
  feature_cards: [{ title: "الوزن", body: `${i + 2} كغم` }, { title: "القدرة", body: `${(i + 1) * 500} واط` }],
}));
const deviceShop: Partial<SectionRenderContext> = {
  product: undefined,
  products: devices,
  categories: SHELVES.map((slug, i) => ({ ...category, id: `c${i + 1}`, name: ["عطور", "شاشات"][i], slug })),
  category_product_ids: {},
};

/** What stands beside a device on a desk, each a kind of its own. */
const deskParts: Product[] = ["كيبورد ميكانيك", "ماوس خفيف", "سماعة كيمنك"].map((name, i) => ({ ...plainProduct, id: `part-${i}`, slug: `part-${i}`, name, category_id: null }));

/** Things with their measure in their names, for the scenes that draw them to size. */
const measured = (...names: string[]): Partial<SectionRenderContext> => ({
  product: undefined,
  products: names.map((name, i) => ({ ...plainProduct, id: `measured-${i}`, slug: `measured-${i}`, name })),
});

/** A car part with the cars written on it. */
const CARS_DEF = { ...steps[0].def, id: "a0000000-0000-4000-8000-0000000000c0", key: "fits_car", name_i18n: { ar: "يركب على" } };
const carPart: Product = {
  ...devices[0],
  attributes: resolveProductAttributes([CARS_DEF], [{ product_id: devices[0].id, attribute_def_id: CARS_DEF.id, value: { ar: "كيا سبورتج 2016 لحد 2022، هيونداي توسان" } }]),
};

/** A tool with what it works on written on it. */
const WORKS_DEF = { ...CARS_DEF, id: "a0000000-0000-4000-8000-0000000000c1", key: "works_on", name_i18n: { ar: "يشتغل على" } };
const tool: Product = {
  ...devices[0],
  attributes: resolveProductAttributes([WORKS_DEF], [{ product_id: devices[0].id, attribute_def_id: WORKS_DEF.id, value: { ar: "خشب، حديد، جلد" } }]),
};

/** A clothes shop: letters, a child's ages, two cloths and three prices, for the sections that ask which one is worn or how much there is to spend. */
const SIZES = ["M", "L", "3-4"];
const clothes: Product[] = ["قميص حرير", "قميص شيفون", "دشداشة"].map((name, i) => ({
  ...plainProduct,
  id: `clothes-${i}`,
  slug: `clothes-${i}`,
  name,
  price: [8_000, 15_000, 40_000][i],
  options: [{ name: "المقاس", option_type: "size", values: SIZES }],
  variant_summary: SIZES.map((size) => ({ id: `clothes-${i}-${size}`, option_values: { المقاس: size }, available: 3, image_url: null })),
}));
const clothesShop: Partial<SectionRenderContext> = { product: undefined, products: clothes };
/** A lipstick sold in two shades. */
const lipstick: Product = {
  ...plainProduct,
  id: "lipstick",
  slug: "lipstick",
  has_variants: true,
  variant_summary: ["أحمر", "وردي"].map((colour) => ({ option_values: { اللون: colour }, available: 3, image_url: null })),
};

/** The page a section sits on, where the perfume's page would leave it empty. */
export const PAGES: Record<string, Partial<SectionRenderContext>> = {
  booking_service: { product: service },
  // One category alone draws no lanes.
  category_lanes: { categories: [category, { ...category, id: "c2", name: "بخور", slug: "incense" }], category_product_ids: { c1: [product.id], c2: [extra.id] } },
  spec_compare: deviceShop,
  setup_builder: deviceShop,
  desk_row: { ...deviceShop, product: devices[0], products: [devices[0], ...deskParts] },
  fit_finder: deviceShop,
  counter_shelf: deviceShop,
  job_picker: deviceShop,
  frame_numbers: measured("إطار 50-20-145", "إطار 54-18-145"),
  feed_days: measured("أكل بزازين 3 كغم", "أكل چلاب 15 كغم"),
  car_picker: { ...deviceShop, products: [carPart] },
  car_check: { ...deviceShop, product: carPart },
  works_on: { ...deviceShop, product: tool },
  spec_bar: { ...deviceShop, product: devices[0] },
  hem_length: clothesShop,
  weight_size: clothesShop,
  hand_spans: clothesShop,
  fabric_sheer: clothesShop,
  price_baskets: clothesShop,
  hand_swatch: { product: lipstick, products: [lipstick] },
  // One of its kinds is the shop's own count of what sells most.
  scent_shelf: { products: [product, extra].map((p, i) => ({ ...p, bestseller_rank: i + 1 })) },
  // The home page brings the reviews of its most reviewed product to this one.
  buyer_words: { product: undefined, products: [extra, { ...product, reviews: BASELINE_REVIEWS }] },
};

/** What each section needs beyond its own schema: names of records in `ctx`. */
const RECORDS: Record<string, Record<string, unknown>> = {
  category_spotlight_pair: { category_slugs: ["perfume"] },
  category_grid: { manual_category_ids: ["c1"] },
  dish_basket: {
    dishes: [{ name_i18n: { ar: "ريوك" }, ingredients_i18n: { ar: `${product.name}، ${extra.name}` }, image_url: "https://cdn.example.com/dish.jpg" }],
  },
  // An amount is money, never the three that a number is filled with.
  price_baskets: { amounts: [{ amount: 20_000 }, { amount: 50_000 }] },
  // A part and a job are a category: a link to any other page holds no products.
  setup_builder: { items: SHELVES.map((slug, i) => ({ label_i18n: { ar: `قطعة ${i + 1}` }, href: `/categories/${slug}` })) },
  job_picker: { items: SHELVES.map((slug, i) => ({ label_i18n: { ar: `شغل ${i + 1}` }, href: `/categories/${slug}`, job_icon: "drill" })) },
  // Only shows words that a product in `ctx` carries.
  stage_tape: {
    items: ["علبة", "قص"].map((word) => ({ label_i18n: { ar: word }, search_word_i18n: { ar: word } })),
  },
  product_finder: {
    questions: [{ attribute_key: "season", prompt_i18n: { ar: "لأي موسم؟" }, answers: [{ value: "summer", label_i18n: { ar: "صيف" } }, { value: "winter", label_i18n: { ar: "شتا" } }] }],
  },
};

/** Every filled-in example of a section, as its schema reads it. */
export function examplesOf(section: AnySectionDefinition): { label: string; props: Record<string, unknown> }[] {
  return filledExamples(section).map(({ label, props }) => ({
    label,
    props: section.schema.parse({ ...props, ...RECORDS[section.type] }) as Record<string, unknown>,
  }));
}

/** Draws a section on the page it belongs to. */
export async function show(section: AnySectionDefinition, props: unknown, over: Partial<SectionRenderContext> | undefined = PAGES[section.type]) {
  const Section = section.render as ComponentType<{ props: unknown; ctx: SectionRenderContext }>;
  const { container } = mountInStore(<Section props={props} ctx={{ ...ctx, ...over }} />);
  // Let what waits for the browser (the saved cart, the booked times) arrive.
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
  return container;
}

const BOOKED_TIMES = { staff: ["سارة", "زينب"].map((name) => ({ id: name, name, service_ids: [] })), busy: [], now: productRuntime.now.getTime() };

/** The browser every example is drawn in: a full cart, nothing on the network, nothing measured. */
export function drawInTestBrowser(): void {
  beforeEach(async () => {
    await useCart.persist.rehydrate();
    withCart(IRAQ_CART);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => Response.json(String(url).startsWith("/api/booking") ? BOOKED_TIMES : {})),
    );
    vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
    class Observer {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
    vi.stubGlobal("IntersectionObserver", Observer);
    vi.stubGlobal("ResizeObserver", Observer);
    HTMLMediaElement.prototype.play = async () => {};
    HTMLImageElement.prototype.decode = async () => {};
    Element.prototype.animate = () => new EventTarget() as Animation;
    Element.prototype.scrollTo = () => {};
    Element.prototype.scrollIntoView = () => {};
  });
  afterEach(() => {
    cleanup();
    window.localStorage.removeItem("schn-my-car");
    vi.unstubAllGlobals();
  });
}
