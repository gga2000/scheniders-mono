import { describe, expect, it } from "vitest";
import { CODES, PLACES, onPhone, refill, stock } from "./machine";

describe("the vending machine", () => {
  it("a phone's four compartments hold the shop's first four", () => {
    const slots = stock(8);
    expect(slots.filter((_, s) => onPhone(s)).sort()).toEqual([0, 1, 2, 3]);
    expect([...slots].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("a small shop fills every compartment all the same", () => {
    for (const count of [1, 2, 3, 5]) for (const product of stock(count)) expect(product).toBeLessThan(count);
  });

  it("what comes forward is not on show already", () => {
    let slots = stock(12);
    let next = CODES.length;
    const phone = CODES.flatMap((_, s) => (onPhone(s) ? [s] : []));
    for (let press = 0; press < 30; press++) {
      const slot = phone[press % phone.length];
      ({ slots, next } = refill(slots, slot, phone, next, 12));
      expect(new Set(phone.map((s) => slots[s])).size).toBe(phone.length);
    }
  });

  it("a shop with one product keeps giving it", () => {
    expect(refill(stock(1), 0, [0, 1, 4, 5], 0, 1)).toEqual({ slots: stock(1), next: 0 });
  });

  it("every compartment has its places on a phone or a computer", () => {
    const [phone, wide] = PLACES.split("@media");
    CODES.forEach((_, s) => expect((onPhone(s) ? phone : wide).includes(`.at-${s}{`)).toBe(true));
    expect(PLACES).not.toMatch(/undefined|NaN/);
  });
});
