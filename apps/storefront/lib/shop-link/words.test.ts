import { describe, expect, it } from "vitest";
import { SHOP_REFUSALS } from "./answers";
import { SHOP_WORDS } from "./words";

const { ar, en } = SHOP_WORDS;

describe("the words on a shop's page", () => {
  it("counts dozens the way it is said", () => {
    expect([1, 2, 3, 10, 11].map(ar.dozens)).toEqual(["درزن واحد", "درزنين", "3 درازن", "10 درازن", "11 درزن"]);
    expect([1, 2].map(en.dozens)).toEqual(["1 dozen", "2 dozen"]);
  });

  it("says what it will owe, what is left to it, or that nothing is", () => {
    expect(ar.after(250_000)).toBe("يصير عليك 250,000");
    expect(ar.after(-250_000)).toBe("يبقى إلك عدنا 250,000");
    expect(ar.after(0)).toBe("يصير حسابك صافي");
  });

  it("says a day the way it is said", () => {
    expect(ar.ago("2026-12-31", "2026-12-31")).toBe("اليوم");
    expect(ar.ago("2026-12-31", "2026-12-30")).toBe("البارحة");
    expect(ar.ago("2026-12-31", "2026-11-05")).toBe("يوم 5/11");
  });

  it("says when the merchant is back, and soon once that time has passed", () => {
    expect(ar.back("2026-12-31T07:30:00+00:00", "2026-12-31")).toBe("نرجعلك 10:30 الصبح");
    expect(ar.back("2027-01-01T06:00:00+00:00", "2026-12-31")).toBe("نرجعلك باجر 9:00 الصبح");
    expect(ar.back(null, "2026-12-31")).toBe("راجعين بعد شوية");
    expect(en.back("2026-12-31T14:00:00+00:00", "2026-12-31")).toBe("Back at 5:00 pm");
    expect(en.back("2027-01-01T06:00:00+00:00", "2026-12-31")).toBe("Back tomorrow at 9:00 am");
  });

  it("names the day a debt comes down", () => {
    expect([ar.planEvery("2027-01-07"), en.planEvery("2027-01-07")]).toEqual(["كل خميس", "every Thursday"]);
    expect([1, 2, 8, 16].map(ar.planWeeks)).toEqual(["على أسبوع واحد", "على أسبوعين", "على 8 أسابيع", "على 16 أسبوع"]);
  });

  it("has something to say for every no", () => {
    for (const words of [ar, en]) for (const reason of SHOP_REFUSALS) expect(words.refused[reason]).toMatch(/\.$/);
  });

  it("never speaks to the shop with a dash or a mark that is not Iraqi", () => {
    const texts = JSON.stringify([ar, en]);
    expect(texts).not.toMatch(/[—–]/);
  });
});
