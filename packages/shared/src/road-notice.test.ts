import { describe, expect, it } from "vitest";
import { ROAD_NOTICE_TEXT, activeRoadNotices, roadNoticeFor, roadNoticeState, withRoadNow } from "./road-notice";
import { baghdadAndProvincesHours, deliveryTimeLine, deliveryTimes, governorateDeliveryHours } from "./service-promises";
import type { StoreCommerceConfig, StoreRoadNotice } from "./types/store-config-v2";

// Friday 25 December 2026, noon in Baghdad.
const NOW = new Date("2026-12-25T09:00:00Z");
const karbala = (over: Partial<StoreRoadNotice> = {}): StoreRoadNotice => ({
  id: "a",
  enabled: true,
  governorates: ["KE"],
  text_i18n: { ar: "بسبب الزيارة، التوصيل يتأخر" },
  delay_days: 2,
  until: "2026-12-28",
  ...over,
});
const shop = (over: StoreCommerceConfig = {}): StoreCommerceConfig => ({
  delivery_promise: { baghdad_hours: 24, provinces_hours: 48 },
  ...over,
});

describe("roadNoticeState", () => {
  it.each([
    ["live", karbala()],
    ["live", karbala({ until: "2026-12-25" })],
    ["ended", karbala({ until: "2026-12-24" })],
    ["ended", karbala({ until: "2026-12-24", enabled: false })],
    ["scheduled", karbala({ from: "2026-12-26" })],
    ["off", karbala({ enabled: false })],
    ["incomplete", karbala({ until: undefined })],
    ["incomplete", karbala({ governorates: ["XX"] })],
    ["incomplete", karbala({ delay_days: 0 })],
    ["incomplete", karbala({ delay_days: 15 })],
    ["incomplete", karbala({ from: "2026-12-29" })],
  ])("%s", (state, notice) => {
    expect(roadNoticeState(notice, NOW)).toBe(state);
  });

  it("ends when the last day ends in Baghdad, three hours before it does in London", () => {
    expect(roadNoticeState(karbala(), new Date("2026-12-28T20:59:00Z"))).toBe("live");
    expect(roadNoticeState(karbala(), new Date("2026-12-28T21:00:00Z"))).toBe("ended");
  });
});

describe("withRoadNow", () => {
  it("hands the store the notices in force and none of the others", () => {
    const seen = withRoadNow(shop({ road_notices: [karbala(), karbala({ id: "b", from: "2026-12-27" })] }), NOW);
    expect(seen).not.toHaveProperty("road_notices");
    expect(seen?.road_now?.map((n) => n.id)).toEqual(["a"]);
  });

  it("drops a stored road_now, and leaves a store without notices as it is", () => {
    const stale = activeRoadNotices([karbala()], NOW);
    expect(withRoadNow(shop({ road_now: stale }), NOW)).toEqual(shop());
    const plain = shop();
    expect(withRoadNow(plain, NOW)).toBe(plain);
    expect(withRoadNow(undefined, NOW)).toBeUndefined();
  });

  it("says a plain reason when the shop wrote none, and survives a broken list", () => {
    expect(activeRoadNotices([karbala({ text_i18n: { ar: " " } })], NOW)[0]?.text_i18n).toEqual(ROAD_NOTICE_TEXT);
    expect(activeRoadNotices([null, "x", {}], NOW)).toEqual([]);
    expect(activeRoadNotices("x", NOW)).toEqual([]);
  });
});

describe("delivery times under a notice", () => {
  const late = withRoadNow(shop({ road_notices: [karbala(), karbala({ id: "b", delay_days: 4 })] }), NOW);

  it("moves only the governorates named, by the longer of two notices", () => {
    expect(roadNoticeFor(late, "KE")?.id).toBe("b");
    expect(roadNoticeFor(late, "NA")).toBeNull();
    expect(governorateDeliveryHours(late, "KE")).toBe(48 + 4 * 24);
    expect(governorateDeliveryHours(late, "NA")).toBe(48);
  });

  it("keeps the shop's usual time for everyone else, and names the late one", () => {
    expect(baghdadAndProvincesHours(late)).toEqual({ baghdad: 24, provinces: 48 });
    expect(deliveryTimes(late, "ar")).toMatchObject({ from: "rates", listed: expect.arrayContaining([{ codes: ["KE"], value: 144 }]) });
    expect(deliveryTimeLine(late, "ar")).not.toBe(deliveryTimeLine(shop(), "ar"));
  });

  it("promises nothing for a shop that set no time", () => {
    const silent = withRoadNow({ road_notices: [karbala()] }, NOW);
    expect(governorateDeliveryHours(silent, "KE")).toBeNull();
  });
});

describe("a governorate with its own time", () => {
  it("is read before the two general times, and a notice adds to it", () => {
    const own = shop({ delivery_promise: { baghdad_hours: 24, provinces_hours: 48, by_governorate: { BA: 72 } } });
    expect(governorateDeliveryHours(own, "BA")).toBe(72);
    expect(governorateDeliveryHours(own, "NA")).toBe(48);
    expect(governorateDeliveryHours(withRoadNow({ ...own, road_notices: [karbala({ governorates: ["BA"] })] }, NOW), "BA")).toBe(120);
  });
});
