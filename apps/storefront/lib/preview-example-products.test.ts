import { describe, expect, it } from "vitest";
import { EXAMPLE_PRODUCT_ID_PREFIX, EXAMPLE_PRODUCT_KINDS, exampleProductsFor } from "@scheniders/shared";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { exampleMaxDiscount, previewExampleProducts } from "./preview-example-products";

const PUBLIC = join(__dirname, "..", "public");

describe("preview example products", () => {
  it("gives every kind of shop four products, each with its photo on disk", () => {
    for (const kind of EXAMPLE_PRODUCT_KINDS) {
      const list = exampleProductsFor(kind);
      expect(list).toHaveLength(4);
      for (const e of list) {
        expect(existsSync(join(PUBLIC, e.image_url))).toBe(true);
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
      expect(p.feature_cards?.length).toBeGreaterThan(0);
    }
  });

  it("works out the hero's biggest discount from the examples", () => {
    expect(exampleMaxDiscount(previewExampleProducts("kids", "t1", "ar"))).toBe(18);
    expect(exampleMaxDiscount([])).toBeNull();
  });
});
