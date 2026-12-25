import { describe, expect, it } from "vitest";
import { anyBeingRead, photoState, type ReceiptRead, type ReceiptReads } from "./receipt-reads";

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
