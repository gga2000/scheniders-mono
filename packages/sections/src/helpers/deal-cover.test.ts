// @vitest-environment jsdom
// The deal cover's <head> script: up before the first paint only for a fresh
// order with a deal coming, on the thank-you page, and never stuck.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEAL_COVER_ATTR, DEAL_COVER_DEADLINE_MS, dealCoverScript, releaseDealCover } from "./deal-cover";

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const ORDER = "70ff6029-0000-4000-8000-000000000000";

function stash(over: Record<string, unknown> = {}) {
  window.sessionStorage.setItem(
    "schn:last-order",
    JSON.stringify({ order_id: ORDER, upsell_token: "t", deal_pending: true, ts: NOW - 5_000, ...over }),
  );
}

/** Run the script exactly as the page does: its own text, nothing in scope. */
function runScript(path = "/checkout/success") {
  window.history.replaceState(null, "", `${path}?order=4261206067`);
  new Function(dealCoverScript())();
}

const covered = () => document.documentElement.hasAttribute(DEAL_COVER_ATTR);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  releaseDealCover();
  window.sessionStorage.clear();
  vi.useRealTimers();
});

describe("dealCoverScript", () => {
  it("covers the thank-you page when a deal is coming for the stashed order", () => {
    stash();
    runScript();
    expect(covered()).toBe(true);
  });

  it("covers a custom-domain store's path and a tenant path alike", () => {
    stash();
    runScript("/s/scheniders/checkout/success");
    expect(covered()).toBe(true);
  });

  it("leaves every other page, an order with no deal, a stale order and a declined deal uncovered", () => {
    stash();
    runScript("/checkout");
    expect(covered()).toBe(false);
    stash({ deal_pending: false });
    runScript();
    expect(covered()).toBe(false);
    stash({ ts: NOW - 61 * 60_000 });
    runScript();
    expect(covered()).toBe(false);
    stash({ deal_declined: ORDER });
    runScript();
    expect(covered()).toBe(false);
    window.sessionStorage.setItem("schn:last-order", "{not json");
    runScript();
    expect(covered()).toBe(false);
  });

  it("lifts itself at the deadline, so a page whose scripts never run is not left covered", () => {
    stash();
    runScript();
    vi.advanceTimersByTime(DEAL_COVER_DEADLINE_MS - 1);
    expect(covered()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(covered()).toBe(false);
  });
});
