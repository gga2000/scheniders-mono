import { describe, expect, it } from "vitest";
import type { Product } from "../../../types";
import { modelName, phonesOf, readModel } from "./models";

const name = (label: string) => {
  const model = readModel(label);
  return model && modelName(model);
};

describe("reading a phone's name", () => {
  it.each([
    ["iPhone 15", "iPhone 15"],
    ["ايفون 15", "iPhone 15"],
    ["آيفون 13 برو ماكس", "iPhone 13 Pro Max"],
    ["iphone 16 pro", "iPhone 16 pro"],
    ["Galaxy S25 Ultra", "Galaxy S25 Ultra"],
    ["سامسونج S24 الترا", "Galaxy S24 Ultra"],
    ["Samsung Galaxy A56", "Galaxy A56"],
    ["Xiaomi Redmi Note 14", "Redmi Note 14"],
    ["ريدمي نوت 13", "Redmi Note 13"],
  ])("«%s» is %s", (label, phone) => expect(name(label)).toBe(phone));

  it.each(["L", "1.5m", "أسود", "متر ونص", "", "iPhone"])("«%s» is no phone", (label) => expect(readModel(label)).toBeNull());
});

const cover = (id: string, more: Partial<Product> = {}) => ({ id, slug: id, name: id, price: 10_000, image_url: `/${id}.jpg`, stock_quantity: 5, reserved_quantity: 0, ...more }) as unknown as Product;
const sizes = (...values: string[]) => ({ options: [{ name: "الموبايل", option_type: "size", values }] }) as unknown as Partial<Product>;
const shown = (products: Product[], named: string[] = [], limit = 9) => phonesOf(products, named, limit).map((f) => [modelName(f.model), f.products.map((p) => p.id)]);

describe("the phones a shop has covers for", () => {
  it("come from the covers' own options, the best covered first", () => {
    expect(shown([cover("a", sizes("iPhone 13", "iPhone 15")), cover("b", sizes("ايفون 15"))])).toEqual([
      ["iPhone 15", ["a", "b"]],
      ["iPhone 13", ["a"]],
    ]);
  });

  it("the shop's own list comes first and in its order, with covers or without", () => {
    expect(shown([cover("a", sizes("iPhone 15", "Galaxy A56"))], ["Galaxy A56", "Pixel 9"])).toEqual([
      ["Galaxy A56", ["a"]],
      ["Pixel 9", []],
      ["iPhone 15", ["a"]],
    ]);
  });

  it("a cover named after one phone is for that phone only", () => {
    expect(shown([cover("كفر iPhone 15 شفاف"), cover("كفر iPhone 13 شفاف")], ["iPhone 15"])).toEqual([["iPhone 15", ["كفر iPhone 15 شفاف"]]]);
  });

  it("leaves out a phone whose covers are all sold", () => {
    const summary = [
      { option_values: { الموبايل: "iPhone 13" }, available: 0 },
      { option_values: { الموبايل: "iPhone 15" }, available: 3 },
    ];
    expect(shown([cover("a", { ...sizes("iPhone 13", "iPhone 15"), variant_summary: summary } as unknown as Partial<Product>)])).toEqual([["iPhone 15", ["a"]]]);
  });

  it("a row the shop has not written yet is skipped", () => {
    expect(shown([cover("a", sizes("iPhone 15"))], ["", "  "])).toEqual([["iPhone 15", ["a"]]]);
  });
});
