import { afterEach, describe, expect, it, vi } from "vitest";
import { baghdadDay, clockText, dateText } from "./store-date";

// Friday 30 October 2026, 22:30 UTC: Saturday the 31st, 01:30, in Baghdad.
const late = new Date("2026-10-30T22:30:00Z");

describe("dateText", () => {
  it("reads the day in Baghdad, with the month names used in Iraq", () => {
    expect(dateText(late, "ar", "date")).toBe("31 تشرين الأول");
    expect(dateText(late, "ar", "weekday")).toBe("السبت");
    expect(dateText(late, "ar", "weekday and date")).toBe("السبت، 31 تشرين الأول");
    expect(dateText(late, "en", "weekday and date")).toBe("Saturday 31 October");
  });

  it("writes Kurdish days and months itself, whatever the browser knows", () => {
    expect(dateText(late, "ku", "weekday and date")).toBe("شەممە، 31ی تشرینی یەکەم");
    for (let month = 0; month < 12; month++) {
      const at = new Date(Date.UTC(2026, month, 15, 9));
      expect(dateText(at, "ku", "date")).toMatch(/^15ی \p{Script=Arabic}[\p{Script=Arabic}\s]+$/u);
    }
  });
});

describe("clockText", () => {
  it("is Baghdad's clock in Latin digits", () => {
    expect(clockText(late, "ar")).toBe("1:30 ص");
    expect(clockText(late, "en")).toBe("1:30 am");
    expect(clockText(late, "ku")).toBe("01:30");
  });
});

describe("baghdadDay", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is the same day wherever the phone is", () => {
    for (const zone of ["America/Los_Angeles", "Asia/Tokyo"]) {
      vi.stubEnv("TZ", zone);
      expect(baghdadDay(late).toISOString()).toBe("2026-10-31T00:00:00.000Z");
    }
  });
});
