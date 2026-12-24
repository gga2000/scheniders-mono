import { describe, expect, it } from "vitest";
import { ORDER_STATUSES, ORDER_STATUS_WORDS } from "@scheniders/shared/order-status-words";
import { changeWords, deliveredShare, governorateName, statusWords } from "./all-stores";
import { parseCustomersQuery, parseOrdersQuery, revealBody, samePersonBody } from "./all-stores-server";

const A = "a0000000-0000-4000-8000-00000000000a";
const B = "b0000000-0000-4000-8000-00000000000b";

describe("All stores words", () => {
  it("names a governorate from the code an order stores, in either language", () => {
    expect(governorateName("BGD", "en")).toBe("Baghdad");
    expect(governorateName("BGD", "ar")).toBe("بغداد");
    expect(governorateName(null, "en")).toBe("No governorate");
  });

  it("writes every status in words, the Arabic ones as the shop's Orders page does", () => {
    expect(Object.fromEntries(ORDER_STATUSES.map((status) => [status, statusWords(status, "en")]))).toEqual({
      new: "New",
      contacted: "Contacted",
      confirmed: "Confirmed",
      cancelled: "Cancelled",
      in_transit: "With courier",
      rejected: "Refused",
      delivered: "Delivered",
      completed: "Completed",
      no_response: "No answer",
      return_pending: "Coming back",
      suspended: "On hold",
      pending_checkout: "Abandoned",
      refund_delivered: "Refunded",
      refund_failed: "Refund failed",
    });
    for (const status of ORDER_STATUSES) expect(statusWords(status, "ar")).toBe(ORDER_STATUS_WORDS.ar[status]);
    expect(statusWords("not_a_status", "ar")).toBe("not_a_status");
  });

  it("compares today with the same time last week", () => {
    expect(changeWords(12, 10, "en")).toEqual({ text: "+20% on this time last week (10)", tone: "good" });
    expect(changeWords(5, 10, "en").tone).toBe("bad");
    expect(changeWords(0, 0, "en").tone).toBe("plain");
  });

  it("gives a delivered share only once a parcel ended", () => {
    expect(deliveredShare(0, 0)).toBeNull();
    expect(deliveredShare(3, 1)).toBe(0.75);
  });
});

describe("All stores filters from the address", () => {
  it("reads the stream's filters and fills the defaults", () => {
    const parsed = parseOrdersQuery(`https://x/api/all-stores/orders?shop=${A}&group=delivered&q=%20ali%20`);
    expect(parsed.success && parsed.data).toMatchObject({ shop: A, group: "delivered", q: "ali", range: "today", limit: 40 });
  });

  it("refuses a value no filter has", () => {
    expect(parseOrdersQuery("https://x/?group=everything").success).toBe(false);
    expect(parseOrdersQuery("https://x/?shop=not-an-id").success).toBe(false);
    expect(parseCustomersQuery("https://x/?sort=phone").success).toBe(false);
  });

  it("sorts customers by spend, highest first, unless told", () => {
    const parsed = parseCustomersQuery("https://x/");
    expect(parsed.success && parsed.data).toMatchObject({ sort: "spent", dir: "desc", offset: 0 });
  });

  it("shows the numbers of one person or one order, never both or none", () => {
    expect(revealBody.safeParse({ key: A }).success).toBe(true);
    expect(revealBody.safeParse({ order_id: A }).success).toBe(true);
    expect(revealBody.safeParse({}).success).toBe(false);
    expect(revealBody.safeParse({ key: A, order_id: B }).success).toBe(false);
  });

  it("joins two different people only", () => {
    expect(samePersonBody.safeParse({ a: A, b: B }).success).toBe(true);
    expect(samePersonBody.safeParse({ a: A, b: A }).success).toBe(false);
  });
});
