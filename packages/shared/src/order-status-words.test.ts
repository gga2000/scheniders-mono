import { describe, expect, it } from "vitest";
import { STATUS_TO_STAGE } from "./order-status";
import { isOrderStatus, ORDER_STATUS_WORDS, ORDER_STATUSES } from "./order-status-words";

describe("order status words", () => {
  it("has a word in both languages for every status, and no two statuses share one", () => {
    for (const words of Object.values(ORDER_STATUS_WORDS)) {
      const list = ORDER_STATUSES.map((status) => words[status]);
      expect(list.every((word) => word.trim().length > 0)).toBe(true);
      expect(new Set(list).size).toBe(ORDER_STATUSES.length);
    }
  });

  it("names every status the shopper's tracker knows", () => {
    expect(Object.keys(STATUS_TO_STAGE).filter((status) => !isOrderStatus(status))).toEqual([]);
    expect(isOrderStatus("toString")).toBe(false);
  });
});
