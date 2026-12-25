import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const send = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }));
let root: Root;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal("fetch", send);
  vi.stubGlobal("PerformanceObserver", { supportedEntryTypes: [] });
  send.mockClear();
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  delete window.__earlyForm;
});

it("sends the first page load once, even when the shopper has moved on", async () => {
  const { SpeedBeacon } = await import("./speed-beacon");
  window.__earlyForm = { fields: [], presses: [], live: new WeakSet(), submits: [], taps: {}, aliveAt: 2900, early: true };
  act(() => root.render(<SpeedBeacon page="product" />));
  act(() => root.render(<SpeedBeacon page="checkout" />));
  expect(send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(20_000);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]?.[0]).toBe("/api/speed");
  expect(JSON.parse(String(send.mock.calls[0]?.[1].body))).toEqual({ page: "product", ready: 2900, early_tap: true });
});
