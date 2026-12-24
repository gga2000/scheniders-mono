import { describe, expect, it } from "vitest";
import { closeRefusal, closeState, gapWords, saveCloseSchema, type DayClose } from "./money-close";

const day = (over: Partial<DayClose["ours"]> = {}, apps: [number, number] | null = null): DayClose => ({
  day: "2026-12-24",
  ours: { qi_iqd: 159000, zain_iqd: 25000, waiting_iqd: 0, refused_iqd: 0, ...over },
  close: apps && { qi_iqd: apps[0], zain_iqd: apps[1], note: null, closed_by: "Karrar", closed_at: "2026-12-24T19:05:00Z" },
});

describe("a day's close", () => {
  it("is quiet with no receipts, open with one waiting, and closed either way", () => {
    expect(closeState(day({ qi_iqd: 0, zain_iqd: 0 }))).toBe("quiet");
    expect(closeState(day({ qi_iqd: 0, zain_iqd: 0, waiting_iqd: 9000 }))).toBe("open");
    expect(closeState(day({}, [159000, 25000]))).toBe("matches");
    expect(closeState(day({}, [184000, 25000]))).toBe("differs");
  });

  it("points at the receipts that explain a difference before blaming a shop", () => {
    expect(gapWords(0, day().ours, "en")).toBeNull();
    expect(gapWords(9000, day({ waiting_iqd: 9000 }).ours, "en")).toBe("9,000 IQD more in the apps than here. Receipts for 9,000 IQD still wait to be checked.");
    expect(gapWords(25000, day().ours, "en")).toContain("Someone paid and sent no receipt.");
    expect(gapWords(-25000, day().ours, "en")).toContain("25,000 IQD less in the apps than here.");
  });

  it("takes whole dinars from zero up and no day to come", () => {
    const body = { day: "2026-12-01", qi_iqd: 0, zain_iqd: 0, note: null };
    expect(saveCloseSchema.safeParse(body).success).toBe(true);
    expect(saveCloseSchema.safeParse({ ...body, qi_iqd: -1 }).success).toBe(false);
    expect(saveCloseSchema.safeParse({ ...body, zain_iqd: 10.5 }).success).toBe(false);
    expect(saveCloseSchema.safeParse({ ...body, day: "2999-01-01" }).success).toBe(false);
    expect(closeRefusal({ code: "P0001", message: "close_day_not_yet" })?.status).toBe(400);
    expect(closeRefusal({ code: "XX000", message: "boom" })).toBeNull();
  });
});
