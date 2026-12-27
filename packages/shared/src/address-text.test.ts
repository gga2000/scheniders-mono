import { describe, expect, it } from "vitest";
import { readAddress, settleAddress, type FoundPlace } from "./address-text";

/** A row of iraq_find_address: one word of the text, unless told otherwise. */
const row = (governorate_code: string, place: string | null, more: Partial<FoundPlace> = {}): FoundPlace => ({
  governorate_code,
  place,
  district: null,
  confidence: "contains",
  aside: false,
  first_word: 1,
  words: 1,
  chars: 5,
  common: false,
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
    expect(named("كربله حي الحسين")).toEqual(["KE", "كربلاء"]);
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

  it("reads a building after the quarter as the way to the door", () => {
    expect(readAddress("البياع عمارة الأطباء طابق 2")).toMatchObject({ where: "البياع", landmark: "عمارة الأطباء" });
    expect(readAddress("الحلة شارع الجامع")).toMatchObject({ where: "شارع الجامع", landmark: null });
    // First in the line it hides nothing: the quarter may follow.
    expect(readAddress("بيت أبو علي الكرادة").where).toBe("بيت أبو علي الكرادة");
  });

  it("splits words as the places list does, so its answer can point at them", () => {
    expect(readAddress("حي حي الجامعة-المنصور الكـــرادة").where).toBe("حي الجامعة المنصور الكرادة");
    expect(readAddress(Array.from({ length: 30 }, (_, i) => `كلمة${i}`).join(" ")).where.split(" ")).toHaveLength(16);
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
  it("is what the customer wrote when the text names the governorate, each word at its best", () => {
    expect(settled("بغداد الكراده قرب ساحة الحرية", [])).toEqual({
      state: "found",
      governorate: "BG",
      governorateName: "بغداد",
      place: "الكرادة",
      landmark: "قرب ساحة الحرية",
    });
    expect(settled("بغداد", [])).toMatchObject({ state: "found", place: null });
    // A real ه at the end stays: in a Kurdish name, and in these words.
    expect(settled("اربيل كويه", [])).toMatchObject({ place: "كويه" });
    expect(settled("بغداد حي المياه", [])).toMatchObject({ place: "حي المياه" });
    // The area, not the whole letter.
    expect(settled("بغداد الكرادة داخل بيت أم علي مال الخياطة", [])).toMatchObject({ place: "الكرادة داخل", landmark: "بيت أم علي مال الخياطة" });
  });

  it("finds the governorate from a place that is in only one", () => {
    expect(settled("زيونه قرب الملعب", [row("BGD", "زيونة")])).toMatchObject({ state: "found", governorate: "BG", governorateName: "بغداد", place: "زيونة", landmark: "قرب الملعب" });
    expect(settled("كراده داخل", [row("BGD", "الكرادة")])).toMatchObject({ place: "الكرادة" });
  });

  it("asks when the place is in several, the biggest governorates first", () => {
    const quarter = (code: string) => row(code, "حي عسكري", { first_word: 2 });
    expect(settled("حي العسكري", [quarter("KRK"), quarter("MOS"), quarter("BAS")])).toEqual({ state: "ask", word: "حي العسكري", options: ["NI", "BA", "KI"] });
    expect(settled("بيتنا يم السوق", [])).toEqual({ state: "ask", word: null, options: [] });
  });

  it("asks about a street or a common name, even when the list has only one", () => {
    expect(settled("شارع المدارس", [row("AMA", "شارع المدارس", { words: 2, aside: true })])).toEqual({ state: "ask", word: "شارع المدارس", options: ["MA"] });
    expect(settled("حي الأمل", [row("KRB", "حي الامل", { first_word: 2, common: true })])).toEqual({ state: "ask", word: "حي الأمل", options: ["KE"] });
    // The governorate of their last order is the likeliest of all.
    expect(settled("حي الأمل", [row("KRB", "حي الامل", { first_word: 2, common: true })], "BG")).toMatchObject({ state: "ask", options: ["BG", "KE"] });
  });

  it("never lets a street or a building speak louder than the quarter", () => {
    expect(settled("السيدية شارع المدارس", [row("BGD", "السيدية"), row("AMA", "شارع المدارس", { first_word: 2, words: 2, aside: true })])).toMatchObject({ governorate: "BG", place: "السيدية" });
    const doctors = (code: string) => row(code, "الأطباء", { first_word: 3, aside: true });
    expect(settled("البياع مجمع الأطباء", [row("BGD", "البياع"), doctors("KRB"), doctors("NJF")])).toMatchObject({ governorate: "BG", place: "البياع" });
  });

  it("lets the street choose between governorates that have the quarter", () => {
    const quarter = (code: string) => row(code, "حي السعد", { first_word: 2, common: true });
    const street = row("NAS", "شارع الروان", { first_word: 3, words: 2, aside: true });
    expect(settled("حي السعد شارع الروان", [quarter("MOS"), quarter("NAS"), street])).toMatchObject({ state: "found", governorate: "DQ", place: "حي السعد" });
  });

  it("lets the governorate they ordered to before settle it, but never against the text", () => {
    const places = [row("KRK", "حي العسكري", { first_word: 2 }), row("MOS", "حي العسكري", { first_word: 2 })];
    expect(settled("حي العسكري", places, "NI")).toMatchObject({ state: "found", governorate: "NI", place: "حي العسكري" });
    expect(settled("حي العسكري", places, "BA")).toMatchObject({ state: "ask", options: ["BA", "NI", "KI"] });
    expect(settled("بيتنا", [], "BA")).toMatchObject({ state: "found", governorate: "BA" });
    expect(settled("شارع المدارس", [row("AMA", "شارع المدارس", { words: 2, aside: true })], "BA")).toMatchObject({ state: "found", governorate: "BA", place: "شارع المدارس" });
    expect(settled("بغداد الكرادة", [], "BA")).toMatchObject({ governorate: "BG" });
  });

  it("reads a whole district before a small quarter called the same", () => {
    const district = row("BGD", null, { district: "الكاظمية", confidence: "district" });
    expect(settled("الكاظمية", [district, row("MOS", "الكاظمية")])).toMatchObject({ state: "found", governorate: "BG", place: "الكاظمية" });
    // Not when it is only a word inside a longer name.
    const street = row("BGD", "عرصات الهندية", { words: 2 });
    const inside = row("KRB", null, { district: "الهندية", confidence: "district", first_word: 2 });
    expect(settled("عرصات الهندية", [street, inside])).toMatchObject({ governorate: "BG", place: "عرصات الهندية" });
  });

  it("trusts a guess that is one slip away, and asks about any other", () => {
    const guess = (code: string, place: string, chars: number) => row(code, place, { confidence: "fuzzy", chars });
    expect(settled("الزعفرنية", [guess("BGD", "زعفرانية", 54)])).toMatchObject({ state: "found", governorate: "BG", place: "الزعفرانية" });
    expect(settled("الصناعة", [guess("KRB", "الصناعي", 50)])).toEqual({ state: "ask", word: "الصناعة", options: ["KE"] });
  });

  it("keeps a governorate that is also a quarter's name among the answers", () => {
    const many = ["BGD", "MOS", "ARB", "NJF", "KRK", "KRB", "AMA"].map((code) => row(code, "القادسية"));
    const answer = settled("القادسية", many);
    expect(answer).toMatchObject({ state: "ask", word: "القادسية" });
    expect(answer.state === "ask" && answer.options).toHaveLength(6);
    expect(answer.state === "ask" && answer.options).toContain("QA");
    expect(settled("القادسية الشامية", [...many, row("DWN", "الشامية", { first_word: 2 })])).toMatchObject({ state: "found", governorate: "QA", place: "الشامية" });
  });
});
