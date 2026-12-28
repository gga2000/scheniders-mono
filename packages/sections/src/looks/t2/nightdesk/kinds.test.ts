// Which part of a desk a product is, told by the name a merchant gave it.

import { describe, expect, it } from "vitest";
import { deskPart } from "./kinds";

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
