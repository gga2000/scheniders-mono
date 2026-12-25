import { describe, expect, it } from "vitest";
import { photoState, type ReceiptRead } from "./receipt-reads";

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
