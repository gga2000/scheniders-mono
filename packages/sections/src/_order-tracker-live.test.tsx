// @vitest-environment jsdom
// order_tracker on the page: which order an answer opens on, how it keeps
// itself up to date, and what it offers when nothing is found.

import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StoreBaseProvider } from "./helpers/store-context";
import { writeCustomerMemory } from "./helpers/customer-memory";
import order_tracker from "./order_tracker";
import { OrderTrackerRender, type PhoneOrder } from "./order_tracker.client";

const NOW = new Date("2026-12-25T09:00:00Z");
const TWO_MINUTES = 120_000;
const PHONE = "07701234567";

const row = (stage: string, day: string): PhoneOrder => ({
  order_number: "•••",
  stage,
  placed_at: `2026-12-${day}T09:00:00+00:00`,
  item_count: 1,
});
const list = (...orders: PhoneOrder[]) => new Response(JSON.stringify({ orders }), { status: 200 });

const lookup = vi.fn<(...args: Parameters<typeof fetch>) => Promise<Response>>();
const asked = () => lookup.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
const box = () => document.querySelector<HTMLInputElement>("input[type=tel]")!;
const stage = () => document.querySelector("article")?.getAttribute("data-stage");
const badge = () => document.querySelector("[data-tracker-live]")?.getAttribute("data-tracker-live");
const later = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function open() {
  render(
    <StoreBaseProvider base="">
      <OrderTrackerRender
        props={order_tracker.defaultProps}
        ctx={
          {
            tenant: { id: "t", business_name: "x", store_config: { contact: { whatsapp_number: "07804445566" } } },
            runtime: { page_id: "track", locale: "ar", breakpoint: "mobile", audience_segments: [], ab_test_arms: {}, now: NOW },
          } as never
        }
      />
    </StoreBaseProvider>,
  );
  await later(0);
}

/** Type the phone (and the number) and press the button. */
async function find(phone: string, orderNumber?: string) {
  fireEvent.change(box(), { target: { value: phone } });
  if (orderNumber) {
    fireEvent.click(screen.getByText("عندك رقم الطلب؟ ضيفه"));
    fireEvent.change(document.querySelector("input[inputmode=numeric]")!, { target: { value: orderNumber } });
  }
  fireEvent.submit(document.querySelector("form")!);
  await later(0);
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", lookup);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  lookup.mockReset();
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a phone's answer", () => {
  it("opens on the order on its way, and stays on it when it arrives", async () => {
    lookup.mockResolvedValueOnce(list(row("cancelled", "24"), row("shipped", "22")));
    await open();
    await find(PHONE);
    expect(stage()).toBe("shipped");

    lookup.mockResolvedValueOnce(list(row("cancelled", "24"), row("delivered", "22")));
    await later(TWO_MINUTES);
    expect(stage()).toBe("delivered");
    expect(document.querySelector("[aria-live=polite]")?.textContent).toContain("تم التسليم");
    // Every order is over now: nothing left to ask about.
    expect(badge()).toBe("off");
    await later(TWO_MINUTES * 3);
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});

describe("an order found by its number", () => {
  it.each([
    ["shipped", "افتح صفحة طلبك"],
    ["no_response", "راسلنا"],
  ])("has one filled button when %s: %s", async (at, words) => {
    const order = { order_number: "4261225001", status: "active", stage: at };
    lookup.mockResolvedValueOnce(new Response(JSON.stringify(order), { status: 200 }));
    await open();
    await find(PHONE, order.order_number);
    expect(stage()).toBe(at);
    const filled = Array.from(document.querySelectorAll("article a, button:not(form *)")).filter((el) =>
      el.classList.contains("bg-bk-primary"),
    );
    expect(filled.map((el) => el.textContent)).toEqual([expect.stringContaining(words)]);
  });
});

describe("keeping itself up to date", () => {
  it("does not say so while the signal is lost, and asks at once when it is back", async () => {
    lookup.mockResolvedValueOnce(list(row("shipped", "22")));
    await open();
    await find(PHONE);
    expect(badge()).toBe("on");

    lookup.mockRejectedValueOnce(new TypeError("offline"));
    await later(TWO_MINUTES);
    expect(badge()).toBe("off");
    expect(stage()).toBe("shipped");

    lookup.mockResolvedValueOnce(list(row("delivered", "22"), row("shipped", "20")));
    await act(async () => void window.dispatchEvent(new Event("online")));
    await later(0);
    expect(stage()).toBe("delivered");
    expect(badge()).toBe("on");
  });

  it("waits as long as a full limit says, then goes on", async () => {
    lookup.mockResolvedValueOnce(list(row("shipped", "22")));
    await open();
    await find(PHONE);

    lookup.mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "Retry-After": "300" } }));
    await later(TWO_MINUTES);
    expect(badge()).toBe("off");
    await later(TWO_MINUTES * 2);
    expect(lookup).toHaveBeenCalledTimes(2);

    lookup.mockResolvedValueOnce(list(row("shipped", "22")));
    await later(TWO_MINUTES);
    expect(lookup).toHaveBeenCalledTimes(3);
    expect(badge()).toBe("on");
  });
});

describe("the form", () => {
  it("marks a wrong phone and lets it go once it is right, asking nothing", async () => {
    await open();
    await find("0770 12");
    expect(lookup).not.toHaveBeenCalled();
    expect(box().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(box());
    fireEvent.change(box(), { target: { value: PHONE } });
    expect(box().getAttribute("aria-invalid")).toBeNull();
    expect(document.querySelector("[role=alert]")).toBeNull();
  });

  it("offers the phone alone when it has no order of that number", async () => {
    lookup.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    await open();
    await find(PHONE, "4261225001");
    expect(document.querySelector("[role=alert]")?.textContent).toContain("ماكو طلب بهذا الرقم على هذا الموبايل.");

    lookup.mockResolvedValueOnce(list(row("shipped", "22")));
    fireEvent.click(screen.getByText("دوّر بالموبايل وحده"));
    await later(0);
    expect(asked()).toEqual([
      { tenant_id: "t", phone: PHONE, order_number: "4261225001" },
      { tenant_id: "t", phone: PHONE },
    ]);
    expect(stage()).toBe("shipped");
  });

  it("holds the phone this browser last ordered with, and waits for the press", async () => {
    writeCustomerMemory("t", { customer_name: "x", phone: PHONE, governorate_code: "BG", address_details: "x" }, NOW.getTime());
    await open();
    expect(box().value).toBe(PHONE);
    expect(lookup).not.toHaveBeenCalled();
  });
});
