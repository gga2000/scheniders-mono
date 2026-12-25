import { describe, expect, it } from "vitest";
import { readAddress, settleAddress, type FoundPlace } from "./address-text";

const row = (governorate_code: string, place: string | null, more: Partial<FoundPlace> = {}): FoundPlace => ({
  governorate_code,
  place,
  district: null,
  confidence: "contains",
  in_street: false,
  first_word: 1,
  words: 1,
  chars: (place ?? "").length,
  ...more,
});
const settled = (text: string, places: FoundPlace[], known: Parameters<typeof settleAddress>[2] = null) => settleAddress(readAddress(text), places, known);

describe("reading an address written like telling a driver", () => {
  it("takes the governorate, the place and what the house is near", () => {
    expect(readAddress("بغداد، الكرادة، قرب ساحة الحرية")).toEqual({
      governorate: "BG",
      governorateName: "بغداد",
      maybe: null,
      where: "الكرادة",
      street: "",
      landmark: "قرب ساحة الحرية",
      tellsMore: true,
    });
  });

  it("knows a governorate by its city, in Arabic, Kurdish and English", () => {
    const named = (text: string) => {
      const { governorate, governorateName } = readAddress(text);
      return [governorate, governorateName];
    };
    expect(named("الموصل حي الزهور")).toEqual(["NI", "الموصل"]);
    expect(named("كربلاء المقدسة حي الحسين")).toEqual(["KE", "كربلاء"]);
    expect(named("هەولێر، عەنکاوە")[0]).toBe("ER");
    expect(named("Baghdad, Mansour")).toEqual(["BG", "بغداد"]);
    expect(named("ذي قار الشطرة")[0]).toBe("DQ");
  });

  it("does not take the name of a street, a bridge or a building for the governorate", () => {
    expect(readAddress("الكوت شارع بغداد").governorate).toBe("WA");
    expect(readAddress("شارع بغداد قرب المحطة").governorate).toBeNull();
    expect(readAddress("عمارة 12 طابق 3 شارع فلسطين")).toMatchObject({ governorate: null, where: "شارع فلسطين" });
    expect(readAddress("العمارة حي الحسين").governorate).toBe("MA");
  });

  it("finds the governorate after the landmark too", () => {
    expect(readAddress("قرب مول المنصور بغداد")).toMatchObject({ governorate: "BG", landmark: "قرب مول المنصور" });
  });

  it("tells each thing the house is near apart", () => {
    expect(readAddress("الكرادة داخل قرب ساحة الحرية مقابل صيدلية النور").landmark).toBe("قرب ساحة الحرية، مقابل صيدلية النور");
  });

  it("keeps house numbers and landmarks away from the place", () => {
    expect(readAddress("بغداد الدورة محلة 822 زقاق 12 دار 5 يم جامع الرحمن")).toMatchObject({ where: "الدورة", landmark: "يم جامع الرحمن" });
    expect(readAddress("بغداد، زيونة، شارع الربيعي")).toMatchObject({ where: "زيونة", street: "شارع الربيعي" });
  });

  it("is only a guess when the governorate's name is also a quarter's", () => {
    expect(readAddress("القادسية")).toMatchObject({ governorate: null, maybe: "QA", where: "القادسية" });
    expect(readAddress("محافظة القادسية الشامية")).toMatchObject({ governorate: "QA", maybe: null });
  });

  it("keeps «بغداد الجديدة» whole", () => {
    expect(readAddress("بغداد الجديدة قرب السوق")).toMatchObject({ governorate: "BG", where: "بغداد الجديدة" });
  });

  it("says when a driver could not go with it", () => {
    expect(["بغداد", "", "،", "محافظة بغداد"].map((text) => readAddress(text).tellsMore)).toEqual([false, false, false, false]);
    expect(readAddress("بغداد الكرادة").tellsMore).toBe(true);
  });
});

describe("what the form shows", () => {
  it("is found when the text names the governorate, with the place as people write it", () => {
    expect(settled("بغداد الكرادة قرب ساحة الحرية", [row("BGD", "كراده")])).toEqual({
      state: "found",
      governorate: "BG",
      governorateName: "بغداد",
      place: "الكرادة",
      landmark: "قرب ساحة الحرية",
    });
    expect(settled("بغداد بيتنا", [])).toMatchObject({ state: "found", governorate: "BG", place: null });
    // Of two names in one entry, the one the customer said.
    expect(settled("بغداد حي العامل", [row("BGD", "حي العباس/ حي العامل")])).toMatchObject({ place: "حي العامل" });
    // A real ه at the end of a Kurdish name stays.
    expect(settled("اربيل كويه", [row("ARB", "كويه")])).toMatchObject({ place: "كويه" });
  });

  it("finds the governorate from a place that is in only one", () => {
    expect(settled("زيونة قرب الملعب", [row("BGD", "زيونة")])).toMatchObject({ state: "found", governorate: "BG", governorateName: "بغداد", place: "زيونة" });
  });

  it("asks when the place is in several, the biggest governorates first", () => {
    expect(settled("حي العسكري", [row("KRK", "حي العسكري"), row("MOS", "حي العسكري"), row("BAS", "حي العسكري")])).toEqual({
      state: "ask",
      word: "حي العسكري",
      options: ["NI", "BA", "KI"],
    });
    expect(settled("بيتنا يم السوق", [])).toEqual({ state: "ask", word: null, options: [] });
  });

  it("lets the governorate already picked settle it, but never against the text", () => {
    const places = [row("KRK", "حي العسكري"), row("MOS", "حي العسكري")];
    expect(settled("حي العسكري", places, "NI")).toMatchObject({ state: "found", governorate: "NI" });
    expect(settled("حي العسكري", places, "BA")).toMatchObject({ state: "ask" });
    expect(settled("بيتنا", [], "BA")).toMatchObject({ state: "found", governorate: "BA", place: null });
    expect(settled("بغداد الكرادة", [row("BGD", "الكرادة")], "BA")).toMatchObject({ governorate: "BG" });
  });

  it("reads a whole district before a small quarter called the same", () => {
    const district = row("BGD", null, { district: "الكاظمية", confidence: "district", chars: 7 });
    expect(settled("الكاظمية", [district, row("MOS", "الكاظمية", { chars: 7 })])).toMatchObject({ state: "found", governorate: "BG", place: "الكاظمية" });
    // Not when it is only a word inside a longer name.
    const street = row("BGD", "عرصات الهندية", { words: 2, chars: 12 });
    const inside = row("KRB", null, { district: "الهندية", confidence: "district", first_word: 2, chars: 5 });
    expect(settled("عرصات الهندية", [street, inside])).toMatchObject({ governorate: "BG" });
  });

  it("shows the quarter, not the street that decided it", () => {
    const quarter = (code: string) => row(code, "حي السعد", { words: 2, chars: 6 });
    const street = row("NAS", "شارع الروان", { first_word: 3, words: 2, chars: 10, in_street: true });
    expect(settled("حي السعد شارع الروان", [quarter("MOS"), quarter("NAS"), street])).toMatchObject({ governorate: "DQ", place: "حي السعد" });
  });
});
