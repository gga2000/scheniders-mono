import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS_TO_STAGE } from "@scheniders/shared/order-status";
import { ORDER_STATUSES, ORDER_STATUS_WORDS } from "@scheniders/shared/order-status-words";
import { REFUND_ORDER_WORDS } from "@scheniders/shared/refund-words";
import { LoadFailure } from "@/lib/load-failure";

/*
 * A shop's "Latest orders" said "No orders yet." when its read failed, so a
 * shop with orders looked like one with none. A failed read now says so.
 *
 * Round 24 structure new 2: a failed re-read (after every step on the shop)
 * threw away the orders on screen. They stay, under a line saying how old.
 */

let read: Record<string, unknown>;
vi.mock("@/hooks/use-merchant-detail", () => ({ useMerchantRecentOrders: () => read }));

const { orderStatus, RecentOrdersSection } = await import("./recent-orders-section");
const render = () => renderToStaticMarkup(createElement(RecentOrdersSection, { merchantId: "m1" }));

beforeEach(() => {
  read = { data: { orders: [] }, isLoading: false, isError: false, error: null, refetch: vi.fn(), isFetching: false };
});

describe("a shop's latest orders", () => {
  it("says there are none when the read answered with none", () => {
    expect(render()).toContain("No orders yet.");
  });

  it("says it could not load them when the read failed, never 'No orders yet.'", () => {
    read = { ...read, data: undefined, isError: true, error: new LoadFailure(500, "recent orders") };
    const html = render();
    expect(html).toContain("Could not load the latest orders.");
    expect(html).toContain("Try again");
    expect(html).not.toContain("No orders yet.");
  });

  it("keeps the orders it showed when a later read fails, and says how old they are", () => {
    const order = {
      id: "o1",
      customer_name: "Zainab",
      customer_phone: null,
      total_iqd: 25_000,
      status: "delivered",
      is_return: false,
      created_at: "2026-11-22T15:00:00Z",
      updated_at: "2026-11-22T15:00:00Z",
      items_count: 1,
    };
    read = {
      ...read,
      data: { orders: [order] },
      isError: true,
      isRefetchError: true,
      error: new TypeError("Failed to fetch"),
      // Read at 20:00 in Baghdad.
      dataUpdatedAt: Date.parse("2026-11-22T17:00:00Z"),
    };
    const html = render();
    expect(html).toContain("Zainab");
    expect(html).toMatch(/Could not refresh the latest orders\. This list is from (Sun 22 Nov, )?20:00\./);
    expect(html).not.toContain("Could not load the latest orders.");
  });

  it("gives a login that may not read them no Try again", () => {
    read = { ...read, data: undefined, isError: true, error: new LoadFailure(403, "recent orders") };
    const html = render();
    expect(html).toContain("Your login cannot open the latest orders.");
    expect(html).not.toContain("Try again");
  });

  // Round 18: 129 "suspended" and 93 "refund_delivered" orders live were printed as raw keys.
  it("names every status an order can hold, never its raw key", () => {
    const words = Object.fromEntries(
      [...new Set([...ORDER_STATUSES, ...Object.keys(STATUS_TO_STAGE)])].map((status) => [status, orderStatus({ status, is_return: false }).word]),
    );
    expect(words).toEqual({
      new: "New",
      contacted: "Contacted",
      confirmed: "Confirmed",
      cancelled: "Cancelled",
      in_transit: "In transit",
      rejected: "Rejected",
      delivered: "Delivered",
      completed: "Completed",
      no_response: "No answer",
      return_pending: "Coming back",
      suspended: "Suspended",
      pending_checkout: "Checkout not finished",
      refund_delivered: "Refund delivered",
      refund_failed: "Refund failed",
    });
    read = {
      ...read,
      data: {
        orders: ["suspended", "refund_delivered", "in_transit"].map((status, i) => ({
          id: `o${i}`,
          status,
          is_return: false,
          customer_name: "Zain",
          customer_phone: null,
          items_count: 1,
          total_iqd: 25_000,
          created_at: "2026-11-19T09:00:00Z",
        })),
      },
    };
    const html = render();
    expect(html).toContain(">Suspended<");
    expect(html).toContain(">Refund delivered<");
    expect(html).toContain(">In transit<");
    expect(html).not.toMatch(/>(suspended|refund delivered)</);
  });

  // Round 19: #100012's refund at -44,750 IQD read "In transit", like a sale going out.
  it("names a refund order in the merchant's refund words", () => {
    const refund = (status: string) => orderStatus({ status, is_return: true }).word;
    expect(refund("in_transit")).toBe("Courier collecting");
    expect(refund("return_pending")).toBe("Pickup pending");
    expect(refund("refund_delivered")).toBe("Refunded to customer");
    expect(refund("rejected")).toBe("Refund failed");
    expect(refund("refund_failed")).toBe("Refund failed");
    // Any other status reads as a sale's does, and a sale keeps its words.
    expect(refund("new")).toBe("New");
    expect(orderStatus({ status: "in_transit", is_return: false }).word).toBe("In transit");

    read = {
      ...read,
      data: {
        orders: [{ id: "r1", status: "in_transit", is_return: true, customer_name: "Zain", customer_phone: null, items_count: 1, total_iqd: -44_750, created_at: "2026-11-12T09:00:00Z" }],
      },
    };
    const html = render();
    expect(html).toContain(">Courier collecting<");
    expect(html).not.toContain(">In transit<");
  });

  // Round 20: the words were a copy of the merchant app's. Both now read one list.
  it("says every refund word the merchant app says, from the one shared list", () => {
    for (const [status, word] of Object.entries(REFUND_ORDER_WORDS.en)) {
      expect(orderStatus({ status, is_return: true }).word).toBe(word);
    }
  });

  it("says the merchant app's Arabic status words when asked in Arabic", () => {
    expect(orderStatus({ status: "delivered", is_return: false }, "ar").word).toBe("تم التوصيل");
    expect(orderStatus({ status: "in_transit", is_return: true }, "ar").word).toBe(REFUND_ORDER_WORDS.ar.in_transit);
    for (const status of ORDER_STATUSES) {
      expect(orderStatus({ status, is_return: false }, "ar").word).toBe(ORDER_STATUS_WORDS.ar[status]);
    }
  });
});
