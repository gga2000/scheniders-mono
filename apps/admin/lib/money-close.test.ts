import { describe, expect, it } from "vitest";
import {
  appNote,
  closeRefusal,
  closeState,
  closedEarly,
  gapsOf,
  likelyReceipts,
  saveCloseSchema,
  uncheckedWords,
  verdictWords,
  type AppSums,
  type CloseApp,
  type DayClose,
  type DayReceipt,
} from "./money-close";

const sums = (in_iqd: number, waiting_iqd = 0, refused_iqd = 0): AppSums => ({ in_iqd, waiting_iqd, refused_iqd });
const day = (over: Partial<DayClose> = {}): DayClose => ({ day: "2026-12-24", ours: { qi: sums(50000), zain: sums(9000) }, by_hand_iqd: 0, close: null, ...over });
const receipt = (id: string, iqd: number, state: DayReceipt["state"] = "in"): DayReceipt => ({
  id,
  tenant_id: "t",
  shop: "Kut Perfumes",
  app: "qi",
  state,
  iqd,
  sent_at: "2026-12-24T09:00:00Z",
  online: false,
  receipt_url: "https://files.test/a.jpg",
  receipt_kind: "image",
});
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
  });

  const waits = (iqd: number) => receipt(`waits-${iqd}`, iqd, "waiting");
  const refused = (iqd: number) => receipt(`refused-${iqd}`, iqd, "refused");
  const note = (gap: number | null, receipts: DayReceipt[], over: { app?: CloseApp; otherGap?: number | null; early?: boolean; closing?: boolean } = {}, lang: "en" | "ar" = "en") =>
    appNote({ app: "qi", gap, otherGap: 0, receipts, early: false, closing: false, ...over }, lang);
  const words = (...asked: Parameters<typeof note>) => note(...asked)?.words ?? null;

  it("names what our figure leaves out before anything is typed, one receipt as one", () => {
    expect(words(null, [waits(9000), refused(7000)])).toBe("A receipt for 9,000 IQD still waits to be checked. A receipt for 7,000 IQD was refused. Not counted above.");
    expect(words(null, [waits(9000)], {}, "ar")).toBe("وصل بـ 9,000\u200E IQD بعده ينتظر الفحص. ما محسوب فوق.");
    expect(words(null, [waits(9000), waits(25000)], {}, "ar")).toBe("وصلين بـ 34,000\u200E IQD بعدهم ينتظرون الفحص. ما محسوبين فوق.");
    expect(words(null, [waits(9000), waits(25000), waits(7000)], {}, "ar")).toBe("3 وصولات بـ 41,000\u200E IQD بعدها تنتظر الفحص. ما محسوبة فوق.");
    expect(words(null, [receipt("a", 50000)])).toBeNull();
  });

  it("keeps a receipt that waits in sight when the app matches, and drops a refused one", () => {
    expect(words(0, [receipt("a", 50000), waits(9000), refused(7000)])).toBe("A receipt for 9,000 IQD still waits to be checked. Not counted above.");
    expect(words(0, [receipt("a", 50000), refused(7000)])).toBeNull();
  });

  it("leaves a receipt that waits to the closing button, unless it may be the difference", () => {
    expect(words(null, [waits(9000)], { closing: true })).toBeNull();
    expect(words(0, [receipt("a", 50000), waits(9000)], { closing: true })).toBeNull();
    expect(words(null, [waits(9000), refused(7000)], { closing: true })).toBe("A receipt for 7,000 IQD was refused. Not counted above.");
    expect(words(9000, [waits(9000)], { closing: true })).toBe("A receipt for 9,000 IQD still waits to be checked, the same as the difference. Check it first.");
  });

  it("names the one receipt as large as the difference, with the receipt to open", () => {
    const counted = receipt("b", 25000);
    expect(note(25000, [receipt("a", 9000), refused(25000)])).toEqual({
      words: "We refused a receipt for 25,000 IQD, the same as the difference. Look at it again.",
      receipt: refused(25000),
    });
    expect(note(-25000, [counted, refused(25000)])?.words).toMatch(/^One receipt for 25,000 IQD is the same as the difference\. It may not be real/);
    expect(note(-25000, [counted, refused(25000)])?.receipt).toBe(counted);
    // One that waits is decided on the Receipts tab, not looked at from here.
    expect(note(9000, [waits(9000)])).toEqual({
      words: "A receipt for 9,000 IQD still waits to be checked, the same as the difference. Check it first.",
      receipt: null,
    });
    // Two of them: nobody can tell which.
    expect(note(-25000, [counted, receipt("d", 25000)])).toEqual({
      words: "A receipt may not be real, or its money came on another day. Check this day's receipts.",
      receipt: null,
    });
  });

  it("asks for the receipts nobody checked before the day is closed", () => {
    expect(uncheckedWords([receipt("a", 25000), receipt("b", 7000, "refused")], "en")).toBeNull();
    const waiting = [receipt("a", 25000, "waiting"), receipt("b", 9000, "waiting"), receipt("c", 9000, "waiting")];
    expect(uncheckedWords(waiting.slice(0, 1), "en")).toBe("A receipt for 25,000 IQD is not checked yet, so it is not counted. Check it before you close.");
    expect(uncheckedWords(waiting, "en")).toBe("3 receipts for 43,000 IQD are not checked yet, so they are not counted. Check them before you close.");
    expect(uncheckedWords(waiting.slice(0, 1), "ar")).toBe("وصل بـ 25,000\u200E IQD بعده ما انفحص، فما محسوب. افحصه قبل ما تسد.");
    expect(uncheckedWords(waiting.slice(0, 2), "ar")).toBe("وصلين بـ 34,000\u200E IQD بعدهم ما انفحصوا، فما محسوبين. افحصهم قبل ما تسد.");
    expect(uncheckedWords(waiting, "ar")).toBe("3 وصولات بـ 43,000\u200E IQD بعدها ما انفحصت، فما محسوبة. افحصها قبل ما تسد.");
  });

  it("explains more in the app by what waits, what was refused, then a payment with no receipt", () => {
    expect(words(16000, [waits(9000), refused(7000)])).toBe("A receipt for 9,000 IQD still waits to be checked. A receipt for 7,000 IQD was refused.");
    expect(words(30000, [waits(9000), waits(4000), refused(7000)])).toBe(
      "2 receipts for 13,000 IQD still wait to be checked. A receipt for 7,000 IQD was refused. Someone may have paid and sent no receipt.",
    );
    expect(words(25000, [], {}, "ar")).toBe("يمكن واحد دفع وما دز وصل.");
  });

  it("explains less in the app by a receipt that is not real, or one that came after an early close", () => {
    const two = [receipt("a", 5000), receipt("b", 4000)];
    expect(words(-9000, two)).toBe("A receipt may not be real, or its money came on another day. Check this day's receipts.");
    expect(words(-9000, two, { early: true })).toBe("These receipts may have come after the day was closed.");
  });

  it("sees one receipt under the wrong app, not two problems", () => {
    expect(words(9000, [receipt("a", 25000)], { otherGap: -9000 })).toBe("Its receipt is counted under Zain Cash.");
    expect(words(-9000, [receipt("a", 25000), receipt("b", 9000)], { app: "zain", otherGap: 9000 })).toBe("One of these receipts was paid into Qi Card.");
    // The other app is not typed yet: nothing to pair it with.
    expect(words(9000, [receipt("a", 25000)], { otherGap: null })).toBe("Someone may have paid and sent no receipt.");
  });

  it("gives the day one verdict", () => {
    const verdict = (qi: number, zain: number, over: { early?: boolean; byHand?: number } = {}) => verdictWords({ qi, zain }, { early: false, byHand: 0, ...over }, "en");
    expect(verdict(0, 0, { early: true })).toBe("Both apps say the same as our receipts.");
    expect(verdict(25000, -25000)).toBe("The total is right, so no money is missing. One receipt is counted under the other app.");
    expect(verdict(25000, -5000)).toBe("Together, the apps have more than our receipts.");
    expect(verdict(0, -5000, { byHand: 9000 })).toBe("Together, the apps have less than our receipts.");
    expect(verdict(-5000, 0, { early: true })).toMatch(/closed before the day was over/);
    // Money added by hand has no receipt and names no app: the first thing to think of when the apps have more.
    expect(verdict(25000, 0, { byHand: 25000 })).toBe(
      "Together, the apps have more than our receipts. 25,000 IQD was added by hand this day, so the difference may be that.",
    );
  });

  it("points at the receipts that alone would explain it", () => {
    const all = [receipt("counted", 25000), receipt("refused", 25000, "refused"), receipt("waiting", 9000, "waiting")];
    const ids = (gap: number | null) => likelyReceipts(all, gap).map((r) => r.id);
    // The app has less: one we counted is not in it. It has more: one we did not count is.
    expect(ids(-25000)).toEqual(["counted"]);
    expect(ids(25000)).toEqual(["refused"]);
    expect(ids(9000)).toEqual(["waiting"]);
    expect(ids(-9000)).toEqual([]);
    expect(ids(0)).toEqual([]);
    expect(ids(null)).toEqual([]);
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
