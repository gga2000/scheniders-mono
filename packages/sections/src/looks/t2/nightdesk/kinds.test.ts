// Which part of a desk a product is, told by the name a merchant gave it.

import { describe, expect, it } from "vitest";
import type { Product } from "../../../types";
import { deskPart, firstOf } from "./kinds";

const part = (name: string) => deskPart({ name, display_name: null })?.key;

describe("the part of a desk a product is", () => {
  it.each([
    ["شاشة 27 إنج 165 هرتز", "screen"],
    ["تجميعة كيمنك كاملة بكرت شاشة", "pc"],
    ["كيبورد ميكانيكي RGB", "keyboard"],
    ["لوحة مفاتيح لاسلكية", "keyboard"],
    ["الماوس الخفيف", "mouse"],
    ["ماوس باد كبير", "pad"],
    ["سماعة كيمنك ويا مايك", "headset"],
    ["حاسبة لابتوب ايسوس", "laptop"],
    ["يدّة تحكم لاسلكية", "controller"],
    ["كراسي كيمنك", "chair"],
    // The maker comes first.
    ["ريزر ماوس لاسلكي", "mouse"],
    ["Logitech G213 كيبورد", "keyboard"],
    ["Razer BlackWidow V4 keyboard", "keyboard"],
    ["PC gaming headset", "headset"],
    ["Gaming PC RTX 4060", "pc"],
    // Kurdish.
    ["ماوسی کیمینگ", "mouse"],
    ["کیبۆردی میکانیکی", "keyboard"],
  ])("«%s» is one", (name, key) => expect(part(name)).toBe(key));

  it.each(["حامل سماعة", "كرت شاشة RTX 4060", "كيبل شاشة", "كفر يدة", "مروحة كيسة", "عطر رجالي", "JBL Tune 520", "2026"])("«%s» is none", (name) => expect(part(name)).toBeUndefined());

  it("goes by the short name a merchant gave it", () => {
    expect(deskPart({ name: "عرض خاص: ماوس خفيف وسريع", display_name: "ماوس خفيف" })?.key).toBe("mouse");
  });
});

describe("the shop's own product for a part of the desk", () => {
  const product = (id: string, name: string, category_id: string | null = null) => ({ id, name, category_id }) as unknown as Product;
  const shelves = { categories: [{ id: "c1", name: "شاشات" }, { id: "c2", name: "كيمنك" }], category_product_ids: { c1: ["lg"] } } as unknown as Parameters<typeof firstOf>[2];

  it("is the first whose name says it, else the first of a category named like it", () => {
    const pool = [product("stand", "حامل شاشة", "c2"), product("lg", "LG 27GP850"), product("pad", "ماوس باد", "c1"), product("mouse", "ماوس خفيف"), product("other", "ماوس ثاني")];
    const found = (keys: string[], from = pool) => firstOf(keys, from, shelves).map((one) => [one.key, one.product.id]);
    expect(found(["screen", "pc", "mouse"])).toEqual([["screen", "lg"], ["mouse", "mouse"]]);
    expect(found(["screen"], [...pool, product("dell", "شاشة ديل")])).toEqual([["screen", "dell"]]);
  });
});
