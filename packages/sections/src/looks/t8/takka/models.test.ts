import { describe, expect, it } from "vitest";
import type { Product } from "../../../types";
import { phonesFor, phonesIn, phonesOf } from "./models";

const names = (text: string, maker?: string) => phonesIn(text, maker).map((m) => m.name);

describe("the phones a text names", () => {
  it.each([
    ["iPhone 15", "iPhone 15"],
    ["ايفون 15", "iPhone 15"],
    ["آي فون ١٥", "iPhone 15"],
    ["آيفون 13 برو ماكس", "iPhone 13 Pro Max"],
    ["iphone 16 pro", "iPhone 16 Pro"],
    ["iPhone 15ProMax", "iPhone 15 Pro Max"],
    ["ايفون15بروماكس", "iPhone 15 Pro Max"],
    ["ايفون برو ماكس 14", "iPhone 14 Pro Max"],
    ["ايفون 13 ماكس", "iPhone 13 Pro Max"],
    ["iPhone 15+", "iPhone 15 Plus"],
    ["iPhone XS Max", "iPhone XS Max"],
    ["ايفون اكس ار", "iPhone XR"],
    ["iphone se 2022", "iPhone SE"],
    ["iPhone 16e", "iPhone 16e"],
    ["ايفون سفن بلس", "iPhone 7 Plus"],
    ["iPhone Air", "iPhone Air"],
    ["Galaxy S25 Ultra", "Galaxy S25 Ultra"],
    ["سامسونج S24 الترا", "Galaxy S24 Ultra"],
    ["سامسونك اس 24 الترا", "Galaxy S24 Ultra"],
    ["Samsung Galaxy A56 5G", "Galaxy A56"],
    ["سامسونج اي 55", "Galaxy A55"],
    ["سامسونج ام 14", "Galaxy M14"],
    ["سامسونج 24 الترا", "Galaxy S24 Ultra"],
    ["Samsung S23 FE", "Galaxy S23 FE"],
    ["Galaxy Z Flip6", "Galaxy Z Flip 6"],
    ["سامسونج فولد 6", "Galaxy Z Fold 6"],
    ["Xiaomi Redmi Note 14", "Redmi Note 14"],
    ["ريدمي نوت 13 برو", "Redmi Note 13 Pro"],
    ["Redmi 13C", "Redmi 13C"],
    ["انفنكس هوت 40", "Infinix Hot 40"],
    ["Honor X9b", "Honor X9B"],
    ["Google Pixel 9 Pro", "Pixel 9 Pro"],
  ])("«%s» is %s", (text, phone) => expect(names(text)).toEqual([phone]));

  it.each([
    ["ايفون 13 / 14 / 15", ["iPhone 13", "iPhone 14", "iPhone 15"]],
    ["كفر ايفون 13 و14 و 15 شفاف", ["iPhone 13", "iPhone 14", "iPhone 15"]],
    ["iPhone 15, 15 Pro, 15 Pro Max", ["iPhone 15", "iPhone 15 Pro", "iPhone 15 Pro Max"]],
    ["ايفون 15 برو / برو ماكس", ["iPhone 15 Pro", "iPhone 15 Pro Max"]],
    ["iPhone 15 & Galaxy S24", ["iPhone 15", "Galaxy S24"]],
  ])("«%s» names several", (text, phones) => expect(names(text)).toEqual(phones));

  it.each([
    ["كفر ايفون 15 برو ماكس شفاف", "iPhone 15 Pro Max"],
    ["كفر شفاف للايفون 15", "iPhone 15"],
    ["كفر ايفون مغناطيس 14 برو", "iPhone 14 Pro"],
    ["كفر A55 جلد", "Galaxy A55"],
    ["كفر S24 الترا", "Galaxy S24 Ultra"],
    ["كفر 15 برو ماكس جلد", "iPhone 15 Pro Max"],
    ["كفر نوت 13 برو", "Redmi Note 13 Pro"],
    ["كفر ايفون 15 مع 2 زجاجة وضمان 12 شهر", "iPhone 15"],
    ["كفر iPhone 16 Pro Max + زجاجة", "iPhone 16 Pro Max"],
    ["كفر 15 برو ايفون", "iPhone 15 Pro"],
    ["شاحن ساعة و ايفون 15", "iPhone 15"],
  ])("a cover called «%s» is for the %s", (text, phone) => expect(names(text)).toEqual([phone]));

  it.each(["L", "1.5m", "أسود", "متر ونص", "", "iPhone", "كيبل ايفون 2 متر", "شاحن ايفون 20 واط", "شاحن 3 في 1", "كيبل ايفون 20W", "كفر تكنولوجيا 5", "128GB", "15", "XS", "كفر Samsung Tab S9", "كفر ساعة S10", "Redmi Buds 5"])("«%s» names no phone", (text) => expect(names(text)).toEqual([]));

  it("a bare number is a phone where its maker is known", () => {
    expect(names("15", "iPhone")).toEqual(["iPhone 15"]);
    expect(names("13 برو", "iPhone")).toEqual(["iPhone 13 Pro"]);
    expect(names("2", "iPhone")).toEqual([]);
  });
});

const cover = (id: string, more: Partial<Product> = {}) => ({ id, slug: id, name: id, price: 10_000, image_url: `/${id}.jpg`, stock_quantity: 5, reserved_quantity: 0, ...more }) as unknown as Product;
const sold = (option: string, values: string[], option_type = "size") => ({ options: [{ name: option, option_type, values }] }) as unknown as Partial<Product>;
const sizes = (...values: string[]) => sold("الموبايل", values);
const fits = (p: Product) => phonesFor(p).map((m) => m.name);

describe("the phones one cover is for", () => {
  it("are the ones it is sold in", () => {
    expect(fits(cover("كفر شفاف", sizes("iPhone 13", "ايفون 15 برو")))).toEqual(["iPhone 13", "iPhone 15 Pro"]);
  });

  it("bare numbers take their maker from the option, the name, or the one value that says it", () => {
    expect(fits(cover("كفر شفاف", sold("موديل الايفون", ["13", "15 برو"])))).toEqual(["iPhone 13", "iPhone 15 Pro"]);
    expect(fits(cover("كفر سامسونج شفاف", sold("الموديل", ["A55", "S24"])))).toEqual(["Galaxy A55", "Galaxy S24"]);
    expect(fits(cover("كفر ايفون شفاف", sold("الموديل", ["13", "14"])))).toEqual(["iPhone 13", "iPhone 14"]);
    expect(fits(cover("كفر شفاف", sold("النوع", ["13", "14", "15 برو ماكس"], "custom")))).toEqual(["iPhone 13", "iPhone 14", "iPhone 15 Pro Max"]);
  });

  it("the length of a cable is no phone", () => {
    expect(fits(cover("كيبل ايفون قماش", sold("الطول", ["1 متر", "2 متر"])))).toEqual([]);
    expect(fits(cover("كيبل ايفون قماش", sold("الطول", ["10", "15"])))).toEqual([]);
  });

  it("its name says it where its options are only colours", () => {
    expect(fits(cover("كفر ايفون 15 برو", sold("اللون", ["أسود", "أبيض"], "color")))).toEqual(["iPhone 15 Pro"]);
  });

  it("a phone whose covers are all sold is left out, whatever the name says", () => {
    const variant_summary = [
      { option_values: { الموبايل: "iPhone 13" }, available: 0 },
      { option_values: { الموبايل: "iPhone 15" }, available: 3 },
    ];
    expect(fits(cover("كفر ايفون 13 و 15", { ...sizes("iPhone 13", "iPhone 15"), variant_summary } as unknown as Partial<Product>))).toEqual(["iPhone 15"]);
  });
});

const shown = (products: Product[], named: string[] = [], limit = 9) => phonesOf(products, named, limit).map((f) => [f.model.name, f.products.map((p) => p.id)]);

describe("the phones a shop has covers for", () => {
  it("the best covered first, a phone written two ways once", () => {
    expect(shown([cover("a", sizes("iPhone 13", "iPhone 15")), cover("b", sizes("ايفون 15"))])).toEqual([
      ["iPhone 15", ["a", "b"]],
      ["iPhone 13", ["a"]],
    ]);
  });

  it("the shop's own list comes first and in its order, with covers or without, and each once", () => {
    expect(shown([cover("a", sizes("iPhone 15", "Galaxy A56"))], ["Galaxy A56", "Pixel 9", "سامسونج A56"])).toEqual([
      ["Galaxy A56", ["a"]],
      ["Pixel 9", []],
      ["iPhone 15", ["a"]],
    ]);
  });

  it("where not every phone has room, one with nothing for it makes way", () => {
    expect(shown([cover("a", sizes("iPhone 15", "iPhone 14"))], ["Galaxy A56", "iPhone 15", "Pixel 9"], 3)).toEqual([
      ["Galaxy A56", []],
      ["iPhone 15", ["a"]],
      ["iPhone 14", ["a"]],
    ]);
  });

  it("a cover never stands under a phone it does not fit", () => {
    const products = [cover("كفر ايفون 15 شفاف"), cover("كفر ايفون 15 برو ماكس شفاف"), cover("كفر سامسونج A56")];
    expect(shown(products, ["iPhone 15", "Galaxy A5"])).toEqual([
      ["iPhone 15", ["كفر ايفون 15 شفاف"]],
      ["Galaxy A5", []],
      ["iPhone 15 Pro Max", ["كفر ايفون 15 برو ماكس شفاف"]],
      ["Galaxy A56", ["كفر سامسونج A56"]],
    ]);
  });

  it("a bare number the shop typed is an iPhone, and a row not written yet is skipped", () => {
    expect(shown([cover("a", sizes("iPhone 15"))], ["", "  ", "14 برو"])).toEqual([
      ["iPhone 14 Pro", []],
      ["iPhone 15", ["a"]],
    ]);
  });
});
