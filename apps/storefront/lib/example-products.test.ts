import { describe, expect, it, vi } from "vitest";
import { EXAMPLE_PRODUCT_ID_PREFIX, EXAMPLE_PRODUCT_KINDS, LOOK_EXAMPLES, exampleProductsFor } from "@scheniders/shared";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Product } from "@/lib/types";

const count = vi.hoisted(() => ({ value: 0 }));
const NOTEBOOKS = vi.hoisted(() => ({ id: "c1", slug: "notebooks" }));
vi.mock("@/lib/queries", () => ({ storeProductCount: async () => count.value, listCategories: async () => [NOTEBOOKS] }));

import { exampleMaxDiscount } from "./example-product";
import {
  EXAMPLE_TOP_UP,
  exampleProducts,
  examplesToShow,
  isExampleProduct,
  liveStoreExamples,
  placeExamples,
} from "./example-products";

const LIVE = { live: true, categories: [] };

const previewExampleProducts = (pack: string, tenant: string, locale: "ar" | "en") =>
  exampleProducts(pack, tenant, locale, { live: false, categories: [] });

const TEMPLATE = {
  template: { direction_id: "scheniders_original", pack_id: "kids", version: 1, applied_at: "2026-12-17", source: "signup" },
} as const;

const PUBLIC = join(__dirname, "..", "public");

describe("example products", () => {
  it("shows a look's own set, each with its photos on disk", () => {
    for (const [id, list] of Object.entries(LOOK_EXAMPLES)) {
      expect(new Set(list.map((e) => e.slug)).size, id).toBe(list.length);
      expect(list.length, id).toBeGreaterThanOrEqual(EXAMPLE_TOP_UP);
      for (const e of list) {
        for (const url of [e.image_url, ...(e.gallery_urls ?? [])]) expect(existsSync(join(PUBLIC, url)), url).toBe(true);
        expect(Number.isInteger(e.price), e.slug).toBe(true);
        expect(e.name_i18n.ar && e.name_i18n.en && e.description_i18n.ar && e.description_i18n.en, e.slug).toBeTruthy();
      }
      const cfg = { template: { ...TEMPLATE.template, direction_id: id } };
      expect(examplesToShow(cfg, 0, "t1", "ar", LIVE).map((p) => p.slug)).toEqual(list.map((e) => e.slug));
      expect(examplesToShow(cfg, EXAMPLE_TOP_UP, "t1", "ar", LIVE)).toEqual([]);
    }
  });

  it("gives every kind of shop four products, each with its five photos on disk", () => {
    for (const kind of EXAMPLE_PRODUCT_KINDS) {
      const list = exampleProductsFor(kind);
      expect(list).toHaveLength(4);
      for (const e of list) {
        const photos = [e.image_url, ...e.gallery_urls, ...e.features.map((f) => f.image_url)];
        expect(new Set(photos).size).toBe(5);
        for (const url of photos) expect(existsSync(join(PUBLIC, url))).toBe(true);
        expect(Number.isInteger(e.price)).toBe(true);
        expect(e.name_i18n.ar && e.name_i18n.en).toBeTruthy();
        expect(e.description_i18n.ar && e.description_i18n.en).toBeTruthy();
      }
    }
  });

  it("falls back to the general examples, and beauty looks to beauty", () => {
    expect(exampleProductsFor(undefined)).toBe(exampleProductsFor("general"));
    expect(exampleProductsFor("nope")).toBe(exampleProductsFor("general"));
    expect(exampleProductsFor("beauty-showcase")).toBe(exampleProductsFor("beauty"));
  });

  it("maps to storefront products in the preview's language with ids no stored product has", () => {
    const ar = previewExampleProducts("kids", "t1", "ar");
    const en = previewExampleProducts("kids", "t1", "en");
    expect(ar[0].name).toBe("مكعبات خشب ملونة");
    expect(en[0].name).toBe("Coloured wooden blocks");
    for (const p of ar) {
      expect(p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX)).toBe(true);
      expect(p.tenant_id).toBe("t1");
      expect(p.gallery_urls).toHaveLength(2);
      expect(p.feature_cards).toHaveLength(2);
      for (const card of p.feature_cards ?? []) expect(card.image_url).toBeTruthy();
    }
  });

  it("works out the hero's biggest discount from the examples", () => {
    expect(exampleMaxDiscount(previewExampleProducts("kids", "t1", "ar"))).toBe(18);
    expect(exampleMaxDiscount([])).toBeNull();
  });

  it("tops a template store up to four, and stops once it has four of its own", () => {
    expect(examplesToShow(TEMPLATE, 0, "t1", "ar", LIVE)).toHaveLength(EXAMPLE_TOP_UP);
    expect(examplesToShow(TEMPLATE, 1, "t1", "ar", LIVE)).toHaveLength(3);
    expect(examplesToShow(TEMPLATE, 4, "t1", "ar", LIVE)).toEqual([]);
    expect(examplesToShow(TEMPLATE, 9, "t1", "ar", LIVE)).toEqual([]);
  });

  it("shows none in a store not started from a template", () => {
    expect(examplesToShow({}, 0, "t1", "ar", LIVE)).toEqual([]);
    expect(examplesToShow(null, 0, "t1", "ar", LIVE)).toEqual([]);
  });

  it("marks live examples, drops the sale price and turns off quick add", () => {
    const live = exampleProducts("kids", "t1", "ar", LIVE);
    const en = exampleProducts("kids", "t1", "en", LIVE);
    expect(live[0].name).toBe("مكعبات خشب ملونة · مثال");
    expect(en[0].name).toBe("Coloured wooden blocks (example)");
    for (const p of live) {
      expect(p.compare_at_price).toBeNull();
      expect(p.sold_by_variant).toBe(true);
      expect(isExampleProduct(p)).toBe(true);
    }
    expect(exampleMaxDiscount(live)).toBeNull();
    expect(isExampleProduct({ id: "4f1c0000-real" })).toBe(false);
  });

  it("reads the store's own count for the live store", async () => {
    const tenant = { id: "t1", store_config_v2: { ...TEMPLATE, default_locale: "ar" as const } };
    count.value = 2;
    expect(await liveStoreExamples(tenant)).toHaveLength(2);
    count.value = 4;
    expect(await liveStoreExamples(tenant)).toEqual([]);
    expect(await liveStoreExamples({ id: "t1", store_config_v2: null })).toEqual([]);
  });

  it("stands a look's examples in its starter categories, those the store still has", async () => {
    count.value = 0;
    const tenant = { id: "t1", store_config_v2: { template: { ...TEMPLATE.template, direction_id: "t4_daftar" }, default_locale: "ar" as const } };
    const standing = (await liveStoreExamples(tenant)).filter((p) => p.category_id).map((p) => [p.slug, p.category_id]);
    expect(standing).toEqual([
      ["daftar-moon-book", NOTEBOOKS.id],
      ["daftar-palm-book", NOTEBOOKS.id],
      ["daftar-pocket-books", NOTEBOOKS.id],
    ]);
  });

  it("counts them in those categories, after the store's own products", () => {
    const examples = [
      { id: "example-1", category_id: "c1" },
      { id: "example-2", category_id: null },
      { id: "example-3", category_id: "c2" },
    ] as Product[];
    const placed = { c1: ["own"] };
    expect(placeExamples(placed, examples)).toEqual({ c1: ["own", "example-1"], c2: ["example-3"] });
    expect(placed).toEqual({ c1: ["own"] });
  });
});
