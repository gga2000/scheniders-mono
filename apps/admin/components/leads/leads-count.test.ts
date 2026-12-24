import { describe, expect, it } from "vitest";
import { leadsCountLine, pageAfterShrink, shortCount } from "./leads-count";

/*
 * Round 5 of the staff console audit: the Leads header read "0 leads in the
 * pipeline" while the list was loading and above "Failed to load leads".
 */

describe("the Leads header line", () => {
  it("counts the leads once they are read", () => {
    expect(leadsCountLine({ count: 1240, neverRead: false })).toBe("1,240 leads");
    expect(leadsCountLine({ count: 1, neverRead: false })).toBe("1 lead");
    expect(leadsCountLine({ count: 0, neverRead: false })).toBe("0 leads");
  });

  it("says how many fit when a filter or search is on", () => {
    expect(leadsCountLine({ count: 9, neverRead: false, filtered: true, finished: 46 })).toBe("9 leads fit");
    expect(leadsCountLine({ count: 1, neverRead: false, filtered: true })).toBe("1 lead fits");
    expect(leadsCountLine({ count: 0, neverRead: false, filtered: true })).toBe("0 leads fit");
  });

  it("names the drafts apart, so it agrees with Lead numbers, which leave them out", () => {
    expect(leadsCountLine({ count: 47, neverRead: false, finished: 46 })).toBe("46 leads, 1 draft");
    expect(leadsCountLine({ count: 46, neverRead: false, finished: 46 })).toBe("46 leads");
    // The two reads can be a moment apart: never a negative number of drafts.
    expect(leadsCountLine({ count: 45, neverRead: false, finished: 46 })).toBe("45 leads");
  });

  it("never says 0 while the read is running", () => {
    expect(leadsCountLine({ count: undefined, neverRead: false })).toBe("Counting leads...");
  });

  it("says nothing over a list that never loaded, where Lead numbers already count the leads", () => {
    // Round 25 UX new 3: "Could not count the leads" sat above "Leads, now 28".
    expect(leadsCountLine({ count: undefined, neverRead: true })).toBeNull();
  });
});

describe("a follower count in a small space", () => {
  it("shortens thousands and millions", () => {
    expect([840, 1_000, 1_240, 9_960, 38_400, 999_600, 1_250_000].map(shortCount)).toEqual([
      "840", "1K", "1.2K", "10K", "38K", "1M", "1.25M",
    ]);
  });
});

/*
 * Round 13 (Reliability new 1). A page past the end of a list that shrank
 * showed no rows; the table now moves to the new last page.
 */
describe("a page past the end", () => {
  it("moves to the new last page", () => {
    expect(pageAfterShrink(3, 28)).toBe(2);
    expect(pageAfterShrink(2, 20)).toBe(1);
    expect(pageAfterShrink(4, 0)).toBe(1);
  });

  it("stays while the page is in the list", () => {
    expect(pageAfterShrink(2, 21)).toBeNull();
    expect(pageAfterShrink(1, 0)).toBeNull();
  });
});
