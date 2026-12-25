import { describe, expect, it } from "vitest";
import { appWords, closeRefusal, closeState, closedEarly, gapsOf, saveCloseSchema, signedIQD, verdictWords, type AppSums, type CloseApp, type DayClose } from "./money-close";

const sums = (in_iqd: number, waiting_iqd = 0, refused_iqd = 0): AppSums => ({ in_iqd, waiting_iqd, refused_iqd });
const day = (over: Partial<DayClose> = {}): DayClose => ({ day: "2026-12-24", ours: { qi: sums(50000), zain: sums(9000) }, close: null, ...over });
const closed = (qi_iqd: number, zain_iqd: number, closed_at = "2026-12-25T06:00:00Z") => ({ qi_iqd, zain_iqd, note: null, closed_by: "Karrar", closed_at });

describe("the state of a day", () => {
  it("matches only when each app matches on its own", () => {
    expect(closeState(day({ close: closed(50000, 9000) }))).toBe("matches");
    expect(closeState(day({ close: closed(75000, 9000) }))).toBe("differs");
    // The same total, but a receipt counted under the wrong app.
    expect(closeState(day({ close: closed(9000, 50000) }))).toBe("differs");
  });

  it("is open while any receipt came, even one waiting or refused, and quiet when none did", () => {
    expect(closeState(day())).toBe("open");
    expect(closeState(day({ ours: { qi: sums(0, 9000), zain: sums(0) } }))).toBe("open");
    expect(closeState(day({ ours: { qi: sums(0), zain: sums(0, 0, 7000) } }))).toBe("open");
    expect(closeState(day({ ours: { qi: sums(0), zain: sums(0) } }))).toBe("quiet");
  });

  it("knows a day closed before midnight in Baghdad", () => {
    expect(closedEarly(day({ close: closed(1, 1, "2026-12-24T20:59:00Z") }))).toBe(true);
    expect(closedEarly(day({ close: closed(1, 1, "2026-12-24T21:01:00Z") }))).toBe(false);
    expect(closedEarly(day())).toBe(false);
  });
});

describe("what a difference is", () => {
  it("counts each app against its own receipts", () => {
    expect(gapsOf({ qi: 75000, zain: 4000 }, day().ours)).toEqual({ qi: 25000, zain: -5000 });
    expect(signedIQD(25000)).toBe("+25,000 IQD");
    expect(signedIQD(-5000)).toContain("-5,000 IQD");
  });

  const words = (gap: number | null, ours: AppSums, over: { app?: CloseApp; otherGap?: number | null; early?: boolean } = {}, lang: "en" | "ar" = "en") =>
    appWords({ app: "qi", gap, otherGap: 0, ours, early: false, ...over }, lang);

  it("names what still waits before anything is typed, and nothing when it matches", () => {
    expect(words(null, sums(0, 9000, 7000))).toBe("Receipts for 9,000 IQD still wait to be checked. Receipts for 7,000 IQD were refused.");
    expect(words(null, sums(50000))).toBeNull();
    expect(words(0, sums(50000, 9000))).toBeNull();
  });

  it("explains more in the app by what waits, what was refused, then a payment with no receipt", () => {
    expect(words(9000, sums(0, 9000))).toBe("Receipts for 9,000 IQD still wait to be checked.");
    expect(words(20000, sums(0, 9000, 7000))).toBe(
      "Receipts for 9,000 IQD still wait to be checked. Receipts for 7,000 IQD were refused: look at them again. Someone may have paid and sent no receipt.",
    );
    expect(words(25000, sums(0), {}, "ar")).toBe("يمكن واحد دفع وما دز وصل.");
  });

  it("explains less in the app by a receipt that is not real, or one that came after an early close", () => {
    expect(words(-9000, sums(9000))).toBe("A receipt may not be real, or its money came on another day. Check this day's receipts.");
    expect(words(-9000, sums(9000), { early: true })).toBe("These receipts may have come after the day was closed.");
  });

  it("sees one receipt under the wrong app, not two problems", () => {
    expect(words(9000, sums(25000), { otherGap: -9000 })).toBe("Its receipt is counted under Zain Cash.");
    expect(words(-9000, sums(34000), { app: "zain", otherGap: 9000 })).toBe("One of these receipts was paid into Qi Card.");
    // The other app is not typed yet: nothing to pair it with.
    expect(words(9000, sums(25000), { otherGap: null })).toBe("Someone may have paid and sent no receipt.");
  });

  it("gives the day one verdict", () => {
    expect(verdictWords({ qi: 0, zain: 0 }, true, "en")).toBe("Both apps say the same as our receipts.");
    expect(verdictWords({ qi: 25000, zain: -25000 }, false, "en")).toBe("The total is right, so no money is missing. One receipt is counted under the other app.");
    expect(verdictWords({ qi: 25000, zain: -5000 }, false, "en")).toBe("Together, the apps have more than our receipts.");
    expect(verdictWords({ qi: 0, zain: -5000 }, false, "en")).toBe("Together, the apps have less than our receipts.");
    expect(verdictWords({ qi: -5000, zain: 0 }, true, "en")).toMatch(/closed before the day was over/);
  });
});

describe("what may be saved", () => {
  it("takes whole dinars for a day that is here", () => {
    const body = { day: "2026-11-28", qi_iqd: 25000, zain_iqd: 0, note: null };
    expect(saveCloseSchema.safeParse(body).success).toBe(true);
    for (const wrong of [{ qi_iqd: 1.5 }, { qi_iqd: -1 }, { day: "2026-02-30" }, { day: "2099-01-01" }, { note: "x".repeat(501) }]) {
      expect(saveCloseSchema.safeParse({ ...body, ...wrong }).success, JSON.stringify(wrong)).toBe(false);
    }
  });

  it("words the database's refusals", () => {
    expect(closeRefusal({ code: "P0001", message: "close_day_not_yet" })?.status).toBe(400);
    expect(closeRefusal({ code: "42501" })?.status).toBe(403);
    expect(closeRefusal({ code: "XX000" })).toBeNull();
  });
});
