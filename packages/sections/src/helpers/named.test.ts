import { describe, expect, it } from "vitest";
import { named } from "./named";

describe("what a name says", () => {
  it.each([
    ["car", "SD card 64GB"],
    ["tea", "Steam iron"],
    ["شغل", "مشغل اسطوانات"],
    ["هيل", "كتاب تأهيل"],
  ])("%s is not in «%s»", (word, name) => expect(named([word])(name)).toBe(false));

  it.each([
    ["bike", "Kids Bikes 20"],
    ["watch", "Watches for men"],
    ["glass", "Tea glasses"],
    ["plates", "Dinner plate"],
    ["سماعة", "كفر للسماعات"],
    ["دراجة", "الدراجات الهوائية"],
    ["چاي أخضر", "اخضر صيني چاي"],
    ["spf", "كريم SPF50"],
  ])("%s is in «%s»", (word, name) => expect(named([word])(name)).toBe(true));

  it("nothing asked for is in no name", () => {
    expect(named([])("بايسكل")).toBe(false);
    expect(named(["", " "])("بايسكل")).toBe(false);
  });
});
