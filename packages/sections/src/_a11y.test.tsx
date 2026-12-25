// @vitest-environment jsdom
// ==============================================================  },
// axe over every store section, filled in, in every layout
// ==============================================================  },
// Catches what a screen reader cannot use: a control or picture without a
// name, a field without a label, broken lists, aria that means nothing. Two
// checks are off because jsdom draws nothing to measure: colour contrast and
// target size.
//
// A new section or layout is covered by itself (see `_filled-props.ts`). If
// it renders nothing here, add the store data it needs to `ctx` below.
// ==============================================================  },

import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, waitFor } from "@testing-library/react";
import axe from "axe-core";
import type { Category, StoreConfigV2 } from "@scheniders/shared";
import { resolveProductAttributes } from "@scheniders/shared/product-attribute";
import { BUILTIN_SECTIONS } from "./index";
import { filledExamples } from "./_filled-props";
import {
  BASELINE_REVIEWS,
  EXPRESS_IRAQ_PDP_PROPS,
  SIGNATURE_HEADER_PROPS,
  SIGNATURE_PDP_PROPS,
  fixtureTenant,
  plainProduct,
  productRuntime,
  variantProduct,
} from "./_pdp-fixtures";
import { SCENT_DEFS, SCENT_DEF_IDS, SCENT_VALUES } from "./_pdp-scent-fixtures";
import { IRAQ_CART } from "./_cart-checkout-fixtures";
import { html, mountInStore, withCart } from "./_cart-checkout-test-utils";
import type { AnySectionDefinition, SectionRenderContext } from "./_types";
import type { Product } from "./types";
import { useCart } from "./helpers/cart-store";
import checkout_form from "./checkout_form";
import pdp_direct_order from "./pdp_direct_order";
import site_footer from "./site_footer";
import site_header from "./site_header";
import { DealOverlay } from "./post_purchase_offer/deal-view";
import { DEAL_COPY_DEFAULTS } from "./post_purchase_offer/deal-copy";

/** Windows that open later, on their own. The deal window has a test below. */
const OPENS_LATER = new Set(["post_purchase_offer", "exit_intent_offer"]);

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
  categories: [category, { ...category, id: "c2", name: "شاشات", slug: "screens" }],
  category_product_ids: {},
};

/** A car part with the cars written on it. */
const CARS_DEF = { ...steps[0].def, id: "a0000000-0000-4000-8000-0000000000c0", key: "fits_car", name_i18n: { ar: "يركب على" } };
const carPart: Product = {
  ...devices[0],
  attributes: resolveProductAttributes([CARS_DEF], [{ product_id: devices[0].id, attribute_def_id: CARS_DEF.id, value: { ar: "كيا سبورتج 2016 لحد 2022، هيونداي توسان" } }]),
};

/** The page a section sits on, where the perfume's page would leave it empty. */
const PAGES: Record<string, Partial<SectionRenderContext>> = {
  booking_service: { product: service },
  // One category alone draws no lanes.
  category_lanes: { categories: [category, { ...category, id: "c2", name: "بخور", slug: "incense" }], category_product_ids: { c1: [product.id], c2: [extra.id] } },
  spec_compare: deviceShop,
  setup_builder: deviceShop,
  fit_finder: deviceShop,
  job_picker: deviceShop,
  car_picker: { ...deviceShop, products: [carPart] },
  car_check: { ...deviceShop, product: carPart },
};

/** What each section needs beyond its own schema: names of records in `ctx`. */
const RECORDS: Record<string, Record<string, unknown>> = {
  category_spotlight_pair: { category_slugs: ["perfume"] },
  category_grid: { manual_category_ids: ["c1"] },
  dish_basket: {
    dishes: [{ name_i18n: { ar: "ريوك" }, ingredients_i18n: { ar: `${product.name}، ${extra.name}` }, image_url: "https://cdn.example.com/dish.jpg" }],
  },
  // Only shows words that a product in `ctx` carries.
  stage_tape: {
    items: ["علبة", "قص"].map((word) => ({ label_i18n: { ar: word }, search_word_i18n: { ar: word } })),
  },
  product_finder: {
    questions: [{ attribute_key: "season", prompt_i18n: { ar: "لأي موسم؟" }, answers: [{ value: "summer", label_i18n: { ar: "صيف" } }, { value: "winter", label_i18n: { ar: "شتا" } }] }],
  },
};

async function violations(root: Element = document.body): Promise<string[]> {
  const result = await axe.run(root, {
    runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
    rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false }, "image-redundant-alt": { enabled: true } },
    resultTypes: ["violations"],
    iframes: false,
  });
  return [
    ...result.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 200)}`)),
    ...namesReadTwice(root),
    ...stripsReadTwice(root),
    ...refusedFieldsWithoutReason(root),
  ];
}

const plain = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();

/** A link or button whose photo is named with words already written inside it reads those words twice. */
function namesReadTwice(root: Element): string[] {
  return [...root.querySelectorAll("a, button")]
    .filter((control) => !control.hasAttribute("aria-label") && !control.hasAttribute("aria-labelledby"))
    .flatMap((control) => [...control.querySelectorAll("img")]
      .filter((img) => plain(img.alt) !== "" && plain(control.textContent).includes(plain(img.alt)))
      .map((img) => `photo name read twice: ${img.alt}`));
}

/** A moving strip draws its words again to close the loop; only the first copy is for reading. */
function stripsReadTwice(root: Element): string[] {
  return [...root.querySelectorAll(".animate-marquee")].flatMap((strip) => {
    const words = [...strip.children].filter((copy) => copy.getAttribute("aria-hidden") !== "true").map((copy) => plain(copy.textContent));
    return words.filter((word, i) => word !== "" && words.indexOf(word) !== i).map((word) => `strip read twice: ${word}`);
  });
}

/** A refused field has to carry its reason, or a shopper who comes back to it hears only "invalid". */
function refusedFieldsWithoutReason(root: Element): string[] {
  return [...root.querySelectorAll('input[aria-invalid="true"], select[aria-invalid="true"], textarea[aria-invalid="true"]')]
    .filter((field) => !(field.getAttribute("aria-describedby") ?? "").split(" ").some((id) => id && plain(document.getElementById(id)?.textContent ?? "") !== ""))
    .map((field) => `refused with no reason tied to it: ${field.getAttribute("name")}`);
}

async function show(section: AnySectionDefinition, props: unknown, over: Partial<SectionRenderContext> = {}) {
  const Section = section.render as ComponentType<{ props: unknown; ctx: SectionRenderContext }>;
  const { container } = mountInStore(<Section props={props} ctx={{ ...ctx, ...over }} />);
  // Let what waits for the browser (the saved cart, the booked times) arrive.
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
  return container;
}

const BOOKED_TIMES = { staff: ["سارة", "زينب"].map((name) => ({ id: name, name, service_ids: [] })), busy: [], now: productRuntime.now.getTime() };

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
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  cleanup();
  window.localStorage.removeItem("schn-my-car");
  vi.unstubAllGlobals();
});

describe("every section, filled in, in every layout", () => {
  it.each(BUILTIN_SECTIONS.map((s) => [s.type, s as AnySectionDefinition] as const))("%s", async (type, section) => {
    const found: Record<string, string[]> = {};
    const seen = new Set([""]);
    for (const { label, props } of filledExamples(section)) {
      const container = await show(section, section.schema.parse({ ...props, ...RECORDS[type] }), PAGES[type]);
      const markup = html(container);
      // Not every choice changes the page: the same markup is read once.
      if (!seen.has(markup)) {
        seen.add(markup);
        const problems = await violations(container);
        if (section.anchor && !container.querySelector(`#${section.anchor}`)) problems.push(`a link to #${section.anchor} finds nothing`);
        if (problems.length > 0) found[label] = problems;
      }
      cleanup();
    }
    expect(found).toEqual({});
    expect(seen.size > 1).toBe(!OPENS_LATER.has(type));
  }, 30_000);
});

describe("states a shopper brings about", () => {
  const phone = (root: Element) => root.querySelector<HTMLInputElement>('input[name="phone"]');
  const refuse = (root: Element) => {
    const form = phone(root)?.closest("form");
    if (!form) throw new Error("no order form");
    fireEvent.submit(form);
  };

  it.each([
    ["checkout", checkout_form, checkout_form.defaultProps],
    ["product page, classic form", pdp_direct_order, SIGNATURE_PDP_PROPS],
    ["product page, express form", pdp_direct_order, EXPRESS_IRAQ_PDP_PROPS],
  ] as [string, AnySectionDefinition, unknown][])("%s after an empty order is refused", async (_name, section, props) => {
    const root = await show(section, props);
    refuse(root);
    await waitFor(() => expect(phone(root)?.getAttribute("aria-invalid")).toBe("true"));
    expect(await violations(root)).toEqual([]);
  });

  it.each([
    ["home", "car_picker"],
    ["product", "car_check"],
  ])("a car written on the %s page, with its answer", async (_page, type) => {
    window.localStorage.setItem("schn-my-car", JSON.stringify({ name: "كيا سبورتج", year: "2018" }));
    const section = BUILTIN_SECTIONS.find((s) => s.type === type) as AnySectionDefinition;
    const root = await show(section, section.defaultProps, PAGES[type]);
    expect(root.querySelector("[role=status]")?.textContent).toContain("يركب على كيا سبورتج 2018");
    expect(await violations(root)).toEqual([]);
  });

  it("checkout says why under every field it refused", async () => {
    const root = await show(checkout_form as AnySectionDefinition, checkout_form.defaultProps);
    const form = phone(root)?.form;
    if (!form) throw new Error("no order form");
    // The browser refuses each empty field in turn. Not through a submit:
    // jsdom answers `:invalid`, which the form asks for, by refusing again.
    form.querySelector = () => null;
    for (const field of form.querySelectorAll(":required")) fireEvent.invalid(field);
    const refused = [...root.querySelectorAll('[aria-invalid="true"]')].map((field) => field.getAttribute("name"));
    expect(refused).toEqual(["name", "phone", "governorate", "city", "address"]);
    expect(await violations(root)).toEqual([]);
  });

  it("the header's menu, open", async () => {
    const root = await show(site_header as AnySectionDefinition, SIGNATURE_HEADER_PROPS);
    const opener = root.querySelector<HTMLElement>('button[aria-haspopup="dialog"], button[aria-expanded="false"]');
    if (!opener) throw new Error("no menu button");
    fireEvent.click(opener);
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
    expect(await violations()).toEqual([]);
  });

  it("the deal after an order", async () => {
    const deadline = Date.now() + 9 * 60_000;
    mountInStore(
      <DealOverlay
        offer={{
          kind: "deal",
          product_id: "p",
          name: "انفوي",
          image_url: "https://cdn.example.com/envoy.png",
          base_price: 24000,
          offer_price: 19000,
          compare_at_price: 42000,
          discount_percentage: 21,
          headline: null,
          description: null,
          expires_at: new Date(deadline).toISOString(),
          attributes: [],
          total_if_added: 55750,
        }}
        locale="ar"
        copy={{
          badge: DEAL_COPY_DEFAULTS.deal_badge_i18n.ar,
          eyebrow: DEAL_COPY_DEFAULTS.deal_eyebrow_i18n.ar,
          headline: DEAL_COPY_DEFAULTS.deal_headline_i18n.ar,
          storePriceLabel: DEAL_COPY_DEFAULTS.deal_store_price_label_i18n.ar,
          hookTitle: DEAL_COPY_DEFAULTS.deal_hook_title_i18n.ar,
          acceptLabel: DEAL_COPY_DEFAULTS.deal_accept_label_i18n.ar,
          lastSub: DEAL_COPY_DEFAULTS.deal_last_sub_i18n.ar,
        }}
        deadline={deadline}
        orderTotal={36750}
        screen={{ kind: "main" }}
        busy={false}
        error={null}
        onAccept={() => {}}
        onDecline={() => {}}
        onExpire={() => {}}
        onDone={() => {}}
      />,
    );
    expect(await violations()).toEqual([]);
  });
});
