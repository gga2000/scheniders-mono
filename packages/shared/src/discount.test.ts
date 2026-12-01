import { describe, it, expect } from "vitest";
import {
  computeDiscount,
  discountCodeFits,
  discountCodeKey,
  discountRedemption,
  discountUsageLimits,
  findActiveDiscount,
} from "./discount";
import { DISCOUNT_CODE_MAX_LENGTH, DISCOUNT_MAX_USES } from "./types/store-config-v2";
import { discountCodeSchema, type DiscountCode } from "./types/discount-code";

const NOW = new Date("2026-06-20T12:00:00Z");

const codes: DiscountCode[] = [
  { code: "SAVE10", kind: "percent", value: 10 },
  { code: "BIG", kind: "percent", value: 50, max_discount_iqd: 20_000 },
  { code: "MINUS5K", kind: "fixed", value: 5_000, min_subtotal_iqd: 30_000 },
  {
    code: "EID",
    kind: "percent",
    value: 25,
    starts_iso: "2026-06-19T00:00:00Z",
    ends_iso: "2026-06-21T00:00:00Z",
  },
  { code: "OFF", kind: "fixed", value: 5_000, enabled: false },
  { code: "BROKEN", kind: "fixed", value: 5_000, ends_iso: "not-a-date" },
];

describe("computeDiscount", () => {
  it("percent off", () => {
    expect(computeDiscount(100_000, "SAVE10", codes, NOW)).toEqual({
      code: "SAVE10",
      amount_iqd: 10_000,
    });
  });

  it("is case-insensitive + trims", () => {
    expect(computeDiscount(100_000, "  save10 ", codes, NOW)?.amount_iqd).toBe(10_000);
  });

  it("caps a percent discount at max_discount_iqd", () => {
    // 50% of 100k = 50k, capped to 20k.
    expect(computeDiscount(100_000, "BIG", codes, NOW)?.amount_iqd).toBe(20_000);
  });

  it("fixed off, gated by min_subtotal", () => {
    expect(computeDiscount(50_000, "MINUS5K", codes, NOW)?.amount_iqd).toBe(5_000);
    expect(computeDiscount(20_000, "MINUS5K", codes, NOW)).toBeNull(); // under min
  });

  it("clamps a fixed discount to the subtotal (never below 0)", () => {
    expect(computeDiscount(3_000, "MINUS5K", [{ code: "MINUS5K", kind: "fixed", value: 5_000 }], NOW)?.amount_iqd).toBe(3_000);
  });

  it("honours the active window", () => {
    expect(computeDiscount(100_000, "EID", codes, NOW)?.amount_iqd).toBe(25_000);
    expect(
      computeDiscount(100_000, "EID", codes, new Date("2026-07-01T00:00:00Z")),
    ).toBeNull(); // expired
    expect(
      computeDiscount(100_000, "EID", codes, new Date("2026-06-01T00:00:00Z")),
    ).toBeNull(); // not started
  });

  it("rejects disabled codes, malformed end_iso, and unknown codes", () => {
    expect(computeDiscount(100_000, "OFF", codes, NOW)).toBeNull();
    expect(computeDiscount(100_000, "BROKEN", codes, NOW)).toBeNull();
    expect(computeDiscount(100_000, "NOPE", codes, NOW)).toBeNull();
  });

  it("guards empty/missing inputs", () => {
    expect(computeDiscount(100_000, "", codes, NOW)).toBeNull();
    expect(computeDiscount(100_000, "SAVE10", undefined, NOW)).toBeNull();
    expect(computeDiscount(0, "SAVE10", codes, NOW)).toBeNull();
  });
});

describe("discount use limits", () => {
  it("counts a code under one key whatever the casing or spaces", () => {
    expect(discountCodeKey("  Welcome10 ")).toBe("welcome10");
    expect(discountCodeKey("WELCOME10")).toBe(discountCodeKey("welcome10"));
  });

  it("is once per phone with no cap for a code saved before the limits existed", () => {
    const old: DiscountCode = { code: "SAVE10", kind: "percent", value: 10 };
    expect(discountUsageLimits(old)).toEqual({ oncePerPhone: true, maxUses: null });
  });

  it("keeps the merchant's switch and cap", () => {
    expect(
      discountUsageLimits({ code: "A", kind: "fixed", value: 1, once_per_phone: false, max_uses: 200 }),
    ).toEqual({ oncePerPhone: false, maxUses: 200 });
    expect(discountUsageLimits({ code: "A", kind: "fixed", value: 1, once_per_phone: true })).toEqual({
      oncePerPhone: true,
      maxUses: null,
    });
  });

  it("treats a cap of 0 as no uses left, never as no cap", () => {
    expect(discountUsageLimits({ code: "A", kind: "fixed", value: 1, max_uses: 0 }).maxUses).toBe(0);
  });

  it("fails closed on a cap it cannot read", () => {
    const broken = [2.5, -1, "200", Number.NaN];
    for (const max_uses of broken) {
      const d = { code: "A", kind: "fixed", value: 1, max_uses } as unknown as DiscountCode;
      expect(discountUsageLimits(d).maxUses).toBe(0);
    }
    // An empty cap stored as null is no cap, like a missing one.
    const empty = { code: "A", kind: "fixed", value: 1, max_uses: null } as unknown as DiscountCode;
    expect(discountUsageLimits(empty).maxUses).toBeNull();
  });

  it("holds a cap above the largest one to the largest, so no order fails on it", () => {
    for (const max_uses of [1_000_000_000, 1e20, Number.MAX_SAFE_INTEGER]) {
      const d = { code: "A", kind: "fixed", value: 1, max_uses } as unknown as DiscountCode;
      expect(discountUsageLimits(d).maxUses).toBe(DISCOUNT_MAX_USES);
      expect(String(discountRedemption(d).max_uses)).toMatch(/^[0-9]{1,9}$/);
    }
    expect(DISCOUNT_MAX_USES).toBe(999_999_999);
    expect(discountUsageLimits({ code: "A", kind: "fixed", value: 1, max_uses: DISCOUNT_MAX_USES }).maxUses).toBe(
      DISCOUNT_MAX_USES,
    );
    // Not a whole number is still unreadable, however big.
    const inf = { code: "A", kind: "fixed", value: 1, max_uses: Number.POSITIVE_INFINITY } as unknown as DiscountCode;
    expect(discountUsageLimits(inf).maxUses).toBe(0);
  });

  it("anything but an explicit false keeps once per phone on", () => {
    const d = { code: "A", kind: "fixed", value: 1, once_per_phone: "no" } as unknown as DiscountCode;
    expect(discountUsageLimits(d).oncePerPhone).toBe(true);
  });

  it("hands the database the key and the limits of the matched code", () => {
    const store: DiscountCode[] = [
      { code: "Welcome10", kind: "percent", value: 10, max_uses: 50 },
    ];
    const matched = findActiveDiscount(" WELCOME10", store, NOW);
    expect(matched).not.toBeNull();
    if (!matched) return;
    expect(discountRedemption(matched)).toEqual({
      code_lower: "welcome10",
      once_per_phone: true,
      max_uses: 50,
    });
  });

  it("does not change the price: limits are the database's to check", () => {
    const limited: DiscountCode[] = [
      { code: "ONCE", kind: "fixed", value: 5_000, once_per_phone: true, max_uses: 0 },
    ];
    expect(computeDiscount(50_000, "ONCE", limited, NOW)?.amount_iqd).toBe(5_000);
  });
});

describe("discountCodeSchema", () => {
  it("parses a code saved before the limit fields existed", () => {
    const old = { code: "SAVE10", kind: "percent", value: 10, enabled: true };
    expect(discountCodeSchema.parse(old)).toEqual(old);
  });

  it("parses the two limit fields", () => {
    const d = { code: "W", kind: "fixed", value: 1000, once_per_phone: false, max_uses: 200 };
    expect(discountCodeSchema.parse(d)).toEqual(d);
  });

  it("refuses a cap that is not a whole number of uses", () => {
    expect(discountCodeSchema.safeParse({ code: "W", kind: "fixed", value: 1, max_uses: -1 }).success).toBe(false);
    expect(discountCodeSchema.safeParse({ code: "W", kind: "fixed", value: 1, max_uses: 1.5 }).success).toBe(false);
    expect(
      discountCodeSchema.safeParse({ code: "W", kind: "fixed", value: 1, max_uses: 999_999_999 }).success,
    ).toBe(true);
    expect(
      discountCodeSchema.safeParse({ code: "W", kind: "fixed", value: 1, max_uses: 1_000_000_000 }).success,
    ).toBe(false);
    expect(
      discountCodeSchema.safeParse({ code: "W", kind: "fixed", value: 1, once_per_phone: "yes" }).success,
    ).toBe(false);
  });

  // Money N-03: create_storefront_order refuses a code longer than 64
  // characters (22023), so every checkout with such a code failed with a
  // general error. The schema holds the same limit, counted after the trim.
  it("takes a code of at most 64 characters once trimmed", () => {
    const code = (n: number) => "A".repeat(n);
    expect(discountCodeSchema.safeParse({ code: code(64), kind: "fixed", value: 1 }).success).toBe(true);
    expect(discountCodeSchema.safeParse({ code: ` ${code(64)} `, kind: "fixed", value: 1 }).success).toBe(true);
    expect(discountCodeSchema.safeParse({ code: code(65), kind: "fixed", value: 1 }).success).toBe(false);
    expect(DISCOUNT_CODE_MAX_LENGTH).toBe(64);
  });
});

describe("a code longer than checkout takes", () => {
  const long = "W".repeat(65);
  const store: DiscountCode[] = [
    { code: long, kind: "fixed", value: 5_000 },
    { code: ` ${"F".repeat(64)} `, kind: "fixed", value: 2_000 },
  ];

  // Saved before the editor limited it: it loads, but is never offered, so
  // the cart says the code is not valid instead of the checkout failing.
  it("is not live, so the cart and the checkout never apply it", () => {
    expect(discountCodeFits(long)).toBe(false);
    expect(findActiveDiscount(long, store, NOW)).toBeNull();
    expect(computeDiscount(50_000, long, store, NOW)).toBeNull();
  });

  it("leaves a 64-character code, spaces around it aside, usable", () => {
    expect(discountCodeFits(` ${"F".repeat(64)} `)).toBe(true);
    expect(computeDiscount(50_000, "F".repeat(64), store, NOW)?.amount_iqd).toBe(2_000);
    expect(discountRedemption(store[1]).code_lower).toHaveLength(64);
  });
});
