import { normalizeArabic } from "@scheniders/shared";
import { describe, expect, it } from "vitest";
import type { Product } from "../../types";
import { findNamed, named } from "./find";

const says = (word: string, name: string) => named(word)(normalizeArabic(name));
const product = (name: string, left = 5) => ({ id: name, slug: name, name, price: 1000, image_url: "/1.jpg", stock_quantity: left, reserved_quantity: 0 }) as unknown as Product;
const names = (products: Product[]) => products.map((p) => p.name);

describe("a word in a name", () => {
  it.each([
    ["شغل", "لابتوب للشغل"],
    ["سماعة", "سماعات اذن"],
    ["سماعة راس", "سماعات بلوتوث للرأس"],
    ["منفوخ", "كفر وردي منفوخة"],
    ["منفوخة", "كفر وردي منفوخ"],
    ["كاميرات", "كاميرا مراقبة"],
    ["Printers", "HP Printer"],
    ["wireless", "Wireless mouse"],
    ["جلد", "كفر جلدي اصلي"],
    ["car", "سماعة Car JBL"],
    ["rtx", "Asus TUF F15 RTX4060"],
    ["headphone", "Women headphones"],
    ["20", "باور بانك 20 الف"],
  ])("«%s» is in «%s»", (word, name) => expect(says(word, name)).toBe(true));

  it.each([
    ["شغل", "مشغل اقراص"],
    ["تصميم", "ماوس بتصميم نحيف"],
    ["فرو", "صورة فروع شجرة"],
    ["car", "SD card"],
    ["omen", "ساعة Women"],
    ["کار", "كارت شاشة"],
    ["سماعة راس", "سماعة اذن"],
    // A word left empty in one language is not in every name.
    ["", "كفر"],
    [" !", "كفر"],
  ])("«%s» is not in «%s»", (word, name) => expect(says(word, name)).toBe(false));
});

describe("finding products", () => {
  const shop = { products: ["كفر جلد", "كفر فرو", "كفر شفاف"].map((name) => product(name)) };

  it("takes the shop's own picks, else what the surest test finds and then the next", () => {
    expect(names(findNamed(shop, ["كفر شفاف"], named("جلد")))).toEqual(["كفر شفاف"]);
    expect(names(findNamed(shop, [], named("شفاف"), named("كفر")))).toEqual(["كفر شفاف", "كفر جلد", "كفر فرو"]);
    expect(findNamed(shop, [], named("سيليكون"))).toEqual([]);
  });

  it("leaves out what is sold out", () => {
    expect(names(findNamed({ products: [product("كفر جلد", 0), product("كفر جلد بني")] }, [], named("جلد")))).toEqual(["كفر جلد بني"]);
  });
});
