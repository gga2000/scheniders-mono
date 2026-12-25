// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ActiveRoadNotice } from "@scheniders/shared";
import { RoadNotice, RoadNoticeList, arrivalShift } from "./road-notice";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

// Thursday 24 December 2026, noon in Baghdad.
const NOW = new Date("2026-12-24T09:00:00Z");
const notice: ActiveRoadNotice = { id: "a", governorates: ["KE"], text_i18n: { ar: "بسبب الزيارة، التوصيل يتأخر" }, delay_days: 2, until: "2026-12-27" };
const shop = { delivery_promise: { baghdad_hours: 24, provinces_hours: 24 }, road_now: [notice] };
let root: Root;
let box: HTMLElement;
const show = (node: React.ReactNode): string => {
  act(() => root.render(node));
  return box.textContent ?? "";
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  box = document.createElement("div");
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("tells the late governorate why and which day instead, and everyone else nothing", () => {
  const text = show(<RoadNotice settings={shop} governorate="KE" locale="ar" />);
  expect(text).toContain("كربلاء: بسبب الزيارة، التوصيل يتأخر");
  expect(text).toContain("يوصلك الأحد بدل الجمعة");
  expect(show(<RoadNotice settings={shop} governorate="NA" locale="ar" />)).toBe("");
  expect(show(<RoadNotice settings={shop} governorate={null} locale="ar" />)).toBe("");
});

it("is not said again where the bar on top already said it", () => {
  expect(show(<RoadNotice settings={shop} governorate="KE" barSaysFor="كربلاء" locale="ar" />)).toBe("");
  expect(show(<RoadNotice settings={shop} governorate="KE" barSaysFor="BG" locale="ar" />)).not.toBe("");
});

it("on top of the store speaks of an order placed today, so a shopper waiting for one does not take the day for theirs", () => {
  expect(show(<RoadNotice settings={shop} governorate="KE" locale="ar" bar />)).toContain("طلب اليوم يوصلك الأحد بدل الجمعة");
  expect(show(<RoadNotice settings={shop} governorate="KE" locale="ar" bar ordered />)).toContain("يتأخر يومين عن الوقت المعتاد");
});

it("names no day the shop never promised, nor one for an order already placed", () => {
  expect(arrivalShift({ road_now: [notice] }, "KE", NOW, "ar")).toBeNull();
  for (const text of [
    show(<RoadNotice settings={{ road_now: [notice] }} governorate="KE" locale="ar" />),
    show(<RoadNotice settings={shop} governorate="KE" locale="ar" ordered />),
  ]) {
    expect(text).toContain("يتأخر يومين عن الوقت المعتاد");
    expect(text).not.toContain("بدل");
  }
});

it("lists every late road with its last day", () => {
  expect(show(<RoadNoticeList settings={shop} locale="en" />)).toMatch(/Karbala.*2 days later, until Sunday/);
});
