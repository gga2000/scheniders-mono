import { describe, expect, it } from "vitest";
import { activityAddress, activityRequest, hasActivityFilter, presetOf, presetRange, rangeWords, readActivityFilters } from "./activity-filters";

/* The Activity page's filters live in its address, so a filtered view is a link. */

const NOOR = "00000000-0000-4000-8000-000000000003";
const SHOP = "10000000-0000-4000-8000-000000000007";
const read = (address: string) => readActivityFilters(new URLSearchParams(address));

describe("the address", () => {
  it("reads back exactly what it was written from", () => {
    const filters = { person: NOOR, shop: SHOP, kind: "money", from: "2026-12-19", to: "2026-12-25", page: 3 } as const;
    expect(read(activityAddress(filters))).toEqual(filters);
  });

  it("is bare with nothing on, and page 1 is not written", () => {
    expect(activityAddress(read(""))).toBe("?");
    expect(hasActivityFilter(read("page=4"))).toBe(false);
  });

  it("leaves out what it cannot read instead of failing the page", () => {
    expect(read("person=noor&shop=1&kind=login&from=2026-02-30&to=0002-01-01&page=-2")).toEqual({
      person: null, shop: null, kind: null, from: null, to: null, page: 1,
    });
    expect(read("page=1.5").page).toBe(1);
  });

  it("reads days written the wrong way round as the days between them", () => {
    expect(read("from=2026-12-24&to=2026-12-20")).toMatchObject({ from: "2026-12-20", to: "2026-12-24" });
  });

  it("asks the server for every filter", () => {
    expect(activityRequest(read(`person=${NOOR}&shop=${SHOP}&kind=money&from=2026-12-24&to=2026-12-24&page=2`), 50)).toBe(
      `/api/activity?page=2&limit=50&staff_id=${NOOR}&tenant_id=${SHOP}&kind=money&date_from=2026-12-24&date_to=2026-12-24`,
    );
  });
});

describe("the day buttons", () => {
  // Thursday.
  const today = "2026-12-24";

  it("are Baghdad days, and the week is Saturday to Friday", () => {
    expect(presetRange("today", today)).toEqual({ from: today, to: today });
    expect(presetRange("yesterday", today)).toEqual({ from: "2026-12-23", to: "2026-12-23" });
    expect(presetRange("week", today)).toEqual({ from: "2026-12-19", to: "2026-12-25" });
    expect(presetRange("week", "2026-12-25")).toEqual({ from: "2026-12-19", to: "2026-12-25" });
    expect(presetRange("week", "2026-12-26")).toEqual({ from: "2026-12-26", to: "2027-01-01" });
  });

  it("light the button a range belongs to today: yesterday's link still shows its own day", () => {
    for (const preset of ["all", "today", "yesterday", "week"] as const) expect(presetOf(presetRange(preset, today), today)).toBe(preset);
    expect(presetOf(presetRange("today", today), "2026-12-25")).toBe("yesterday");
    // On a Saturday the week and the day are two different buttons.
    expect(presetOf(presetRange("week", "2026-12-26"), "2026-12-26")).toBe("week");
    expect(presetOf({ from: "2026-12-01", to: "2026-12-03" }, today)).toBe("picked");
  });

  it("have words for any range", () => {
    // 00:30 in Baghdad on the 24th: still the 23rd in UTC.
    const now = new Date("2026-12-23T21:30:00Z");
    expect(rangeWords({ from: null, to: null }, now)).toBeNull();
    expect(rangeWords({ from: "2026-12-24", to: "2026-12-24" }, now)).toBe("Today");
    expect(rangeWords({ from: "2026-12-18", to: "2026-12-18" }, now)).toBe("Fri 18 Dec");
    expect(rangeWords({ from: "2026-12-18", to: "2026-12-20" }, now)).toBe("Fri 18 Dec to Sun 20 Dec");
    expect(rangeWords({ from: "2026-12-18", to: null }, now)).toBe("Since Fri 18 Dec");
    expect(rangeWords({ from: null, to: "2026-12-18" }, now)).toBe("Until Fri 18 Dec");
  });
});
