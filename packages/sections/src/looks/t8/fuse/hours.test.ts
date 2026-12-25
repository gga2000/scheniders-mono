import { describe, expect, it } from "vitest";
import { hoursOf, hoursText } from "./hours";

describe("how long a battery lasts", () => {
  it("is its energy, less what is lost on the way, over what is on", () => {
    expect(hoursOf({ wh: 500, max_watts: 600 }, 50)).toBeCloseTo(8.5);
    expect(hoursOf({ wh: 500, max_watts: 600 }, 100)).toBeCloseTo(4.25);
  });

  it("is not said when nothing is on, or more than it can feed", () => {
    expect(hoursOf({ wh: 74, max_watts: 22 }, 0)).toBeNull();
    expect(hoursOf({ wh: 74, max_watts: 22 }, 130)).toBeNull();
    expect(hoursOf({ wh: 74, max_watts: 22 }, 22)).not.toBeNull();
  });

  it.each([
    [0.02, "5 دقيقة", "5 minutes"],
    [0.8, "45 دقيقة", "45 minutes"],
    [1.9, "ساعة", "1 hour"],
    [2.4, "ساعتين", "2 hours"],
    [7.9, "7 ساعات", "7 hours"],
    [11, "11 ساعة", "11 hours"],
    [47.9, "47 ساعة", "47 hours"],
    [50, "يومين", "2 days"],
    [100, "4 أيام", "4 days"],
    [290, "12 يوم", "12 days"],
  ])("%s hours is «%s»", (hours, ar, en) => {
    expect(hoursText(hours, "ar")).toBe(ar);
    expect(hoursText(hours, "en")).toBe(en);
  });
});
