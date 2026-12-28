import { describe, expect, it } from "vitest";
import { isMaterial, MATERIAL_IDS, materialName, readWorksOn, workedOnName, writeWorksOn } from "./works-on";
import type { LocaleCode } from "./types/store-config-v2";

const LOCALES: LocaleCode[] = ["ar", "en", "ku"];
const ids = (line: string) => readWorksOn(line).map((one) => one.id);
const names = (line: string, locale: LocaleCode) => readWorksOn(line).map((one) => workedOnName(one, locale));

describe("the materials a tool works on", () => {
  it.each([
    ["خشب، حديد، طابوق", ["wood", "iron", "brick"]],
    ["خشب وحديد وطابوق", ["wood", "iron", "brick"]],
    ["الخشب و الحديد", ["wood", "iron"]],
    ["Wood, metal and brick", ["wood", "iron", "brick"]],
    ["دار، ئاسن", ["wood", "iron"]],
    ["wood / PVC\nglass", ["wood", "plastic", "glass"]],
    ["سيراميك؛ كرانيت", ["tile", "marble"]],
  ])("reads «%s»", (line, expected) => expect(ids(line)).toEqual(expected));

  it("says each in the reader's language", () => {
    expect(names("خشب، حديد", "en")).toEqual(["Wood", "Metal"]);
    expect(names("Wood, metal", "ar")).toEqual(["خشب", "حديد"]);
    expect(names("خشب", "ku")).toEqual(["دار"]);
  });

  it("keeps the shop's own word where a material has two, and never renames a near kin", () => {
    expect(names("طابوك، رخام", "ar")).toEqual(["طابوك", "رخام"]);
    expect(names("طابوك، رخام", "en")).toEqual(["Brick", "Marble"]);
    expect(names("سيراميك، ستيل", "en")).toEqual(["Ceramic", "Steel"]);
  });

  it("gives longer wording the photo, and leaves the words alone", () => {
    expect(readWorksOn("خشب صلب لحد 10 ملم")).toEqual([{ id: "wood", said: "خشب صلب لحد 10 ملم" }]);
    expect(names("خشب صلب", "en")).toEqual(["خشب صلب"]);
  });

  it("shows a plaster board on the plaster's photo, by its own name", () => {
    expect(ids("خشب، جبسن بورد، جبس")).toEqual(["wood", "plaster", "plaster"]);
    expect(names("جبسن بورد", "ar")).toEqual(["جبسن بورد"]);
    expect(names("جبسن بورد", "en")).toEqual(["Drywall"]);
    expect(names("Gypsum board", "ar")).toEqual(["جبسن بورد"]);
  });

  it("has no photo for a word it does not know, and still shows it", () => {
    expect(readWorksOn("جلد، ورق وكارتون")).toEqual([
      { id: null, said: "جلد" },
      { id: null, said: "ورق وكارتون" },
    ]);
  });

  it("names a material once, however it is spelled", () => {
    expect(names("خشب، الخشب، wood، حديد", "ar")).toEqual(["خشب", "حديد"]);
    expect(names("خشب، خشب صلب", "ar")).toEqual(["خشب", "خشب صلب"]);
  });

  it("reads nothing out of nothing", () => {
    for (const line of ["", "  ", "،،", " - / . "]) expect(readWorksOn(line)).toEqual([]);
  });

  it("writes a line it reads back the same, in both languages the product keeps", () => {
    const list = readWorksOn("خشب، ستانلس، جلد صناعي، جام");
    for (const locale of ["ar", "en"] as const) expect(readWorksOn(writeWorksOn(list, locale)).map((one) => one.id)).toEqual(list.map((one) => one.id));
    expect(writeWorksOn(list, "en")).toBe("Wood, Stainless steel, جلد صناعي, Glass");
  });

  it("knows a material from its near kin", () => {
    const [brick, ceramic, hard] = readWorksOn("طابوك، سيراميك، خشب صلب");
    expect(isMaterial(brick, "brick")).toBe(true);
    expect(isMaterial(ceramic, "tile")).toBe(false);
    expect(isMaterial(hard, "wood")).toBe(false);
  });

  it("finds every material again from its name in every language, and no name twice", () => {
    for (const locale of LOCALES) {
      const all = MATERIAL_IDS.map((id) => materialName(id, locale));
      expect(new Set(all).size).toBe(MATERIAL_IDS.length);
      expect(ids(all.join("، "))).toEqual(MATERIAL_IDS);
    }
  });
});
