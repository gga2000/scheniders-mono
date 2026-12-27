import { describe, expect, it } from "vitest";
import { anyBeingRead, photoState, readLines, type CheckKey, type ReceiptRead, type ReceiptReads } from "./receipt-reads";

const SENT = "2026-11-29T07:00:00Z";
const later = (minutes: number) => Date.parse(SENT) + minutes * 60_000;
const read = (over: Partial<ReceiptRead>) => ({ state: "read", checks: { amount: true }, ...over }) as ReceiptRead;

describe("photoState", () => {
  const on = { mode: "read", has_key: true } as const;

  it("says nothing while the reader is off or has no key", () => {
    expect(photoState(undefined, undefined, SENT, later(60))).toBeNull();
    expect(photoState({ mode: "off", has_key: true }, undefined, SENT, later(60))).toBeNull();
    expect(photoState({ mode: "credit", has_key: false }, undefined, SENT, later(60))).toBeNull();
  });

  it("gives the reader three minutes, then says the photo was not read", () => {
    expect(photoState(on, undefined, SENT, later(1))).toBe("reading");
    expect(photoState(on, undefined, SENT, later(4))).toBe("failed");
  });

  it("goes by the read itself once there is one, also after the reader was switched off", () => {
    expect(photoState({ mode: "off", has_key: true }, read({}), SENT, later(60))).toBe("read");
    expect(photoState(on, read({ state: "reading" }), SENT, later(60))).toBe("reading");
    expect(photoState(on, read({ checks: null }), SENT, later(60))).toBe("failed");
  });
});

describe("anyBeingRead", () => {
  const reads = (rows: ReceiptRead[], mode: ReceiptReads["mode"] = "read"): ReceiptReads => ({ mode, by: "Ali", full: false, has_key: true, reads: rows });
  const waiting = [{ id: "a", created_at: SENT }, { id: "b", created_at: SENT }];

  it("is true until every waiting photo was read, or given up on", () => {
    expect(anyBeingRead(reads([read({ id: "a" })]), waiting, later(1))).toBe(true);
    expect(anyBeingRead(reads([read({ id: "a" }), read({ id: "b" })]), waiting, later(1))).toBe(false);
    expect(anyBeingRead(reads([read({ id: "a" })]), waiting, later(4))).toBe(false);
  });

  it("is false with the reader off, before the first answer, and with nobody waiting", () => {
    expect(anyBeingRead(reads([], "off"), waiting, later(1))).toBe(false);
    expect(anyBeingRead(undefined, waiting, later(1))).toBe(false);
    expect(anyBeingRead(reads([]), [], later(1))).toBe(false);
  });
});

describe("readLines", () => {
  const fine = { amount: true, number: true, day: true, account: true, real: true };
  const FACTS = { app: "qi_card", amount_iqd: 9000, transfer_no: "TX1", paid_on: "2026-11-29", to_account: "9012", doubt: null, doubt_about: null } as const;
  const lines = (over: Partial<ReceiptRead>, lang: "ar" | "en") => readLines(read({ ...FACTS, checks: fine, ...over }), lang);
  const wrong = (over: Partial<ReceiptRead>, lang: "ar" | "en" = "ar") =>
    Object.fromEntries(lines(over, lang).filter((line) => line.good === null).map((line) => [line.key, line.wrong])) as Partial<Record<CheckKey, string[]>>;

  it("says what is good about every line when nothing is in doubt", () => {
    expect(lines({}, "en").map((line) => line.good)).toEqual([
      "Same amount",
      "Number is new",
      "Paid the day it was sent, or the day before",
      "To our account",
      "Looks real",
    ]);
  });

  it("puts the red mark on the amount that looks edited, not on the receipt as a whole", () => {
    const edited = { doubt: "الخط يختلف عن باقي الوصل.", doubt_about: "amount" } as const;
    expect(wrong(edited)).toEqual({ amount: ["الخط يختلف عن باقي الوصل."] });
    expect(wrong(edited, "en")).toEqual({ amount: ["Looks edited, see the photo", "الخط يختلف عن باقي الوصل."] });
    expect(wrong({ doubt_about: "day" })).toEqual({ day: ["يبين معدّل، شوف الصورة"] });
  });

  it("says both when the amount is another one and looks edited too", () => {
    expect(wrong({ doubt: "الخط يختلف.", doubt_about: "amount", checks: { ...fine, amount: false } })).toEqual({
      amount: ["مو نفس اللي كتبه المتجر", "الخط يختلف."],
    });
  });

  it("keeps a doubt about the whole receipt on its last line, and a line that could not be read on its own", () => {
    expect(wrong({ doubt: "هذا رسم مو وصل.", checks: { ...fine, real: false } })).toEqual({ real: ["هذا رسم مو وصل."] });
    expect(wrong({ doubt: "هذا رسم مو وصل.", checks: { ...fine, real: false } }, "en")).toEqual({
      real: ["Look at the photo yourself", "هذا رسم مو وصل."],
    });
    expect(wrong({ transfer_no: null, checks: { ...fine, number: false } })).toEqual({ number: ["ما انقرى، شوف الصورة"] });
    expect(wrong({ checks: { ...fine, number: false } })).toEqual({ number: ["مستعمل من قبل"] });
    // The transfer is not finished: said on the last line, beside the doubt on the amount.
    expect(wrong({ doubt: "الخط يختلف.", doubt_about: "amount", checks: { ...fine, real: false } })).toEqual({
      amount: ["الخط يختلف."],
      real: ["شوف الصورة بنفسك"],
    });
  });
});
