import { describe, expect, it } from "vitest";
import { quoteDelivery, summarizeDelivery } from "./delivery-summary";
import { computeDeliveryFee, FLAT_DELIVERY_FEE_IQD } from "./delivery";
import { IRAQ_GOVERNORATES } from "./governorates";
import type { GovernorateShippingConfig } from "./types/store-config-v2";

const SMALL = { subtotalIqd: 30000, itemCount: 1 };

describe("summarizeDelivery", () => {
  it("reports the legacy flat fee with no config at all", () => {
    expect(summarizeDelivery(undefined, SMALL)).toEqual({
      kind: "legacy",
      fee: { min: FLAT_DELIVERY_FEE_IQD, max: FLAT_DELIVERY_FEE_IQD },
      free_threshold_iqd: null,
      eta_hours: null,
    });
  });

  it("calls one fee everywhere 'flat' — the common Iraqi case", () => {
    const s = summarizeDelivery(
      { shipping: { default_rate: { fee_iqd: 5000, free_threshold_iqd: 75000, eta_hours: 24 } } },
      SMALL,
    );
    expect(s.kind).toBe("flat");
    expect(s.fee).toEqual({ min: 5000, max: 5000 });
    expect(s.free_threshold_iqd).toBe(75000);
    expect(s.eta_hours).toEqual({ min: 24, max: 24 });
  });

  it("calls a free store free (the delivery-fee screen's 'free' answer: fee 0)", () => {
    const s = summarizeDelivery({ shipping: { default_rate: { fee_iqd: 0 } } }, SMALL);
    expect(s.kind).toBe("flat");
    expect(s.fee).toEqual({ min: 0, max: 0 });
    expect(s.free_threshold_iqd).toBeNull();
  });

  it("is still flat when overrides merely repeat the default", () => {
    const s = summarizeDelivery(
      { shipping: { default_rate: { fee_iqd: 5000 }, rates: { BG: { fee_iqd: 5000 }, BA: { fee_iqd: 5000 } } } },
      SMALL,
    );
    expect(s.kind).toBe("flat");
  });

  it("reports a range only when the numbers actually differ", () => {
    const s = summarizeDelivery(
      { shipping: { default_rate: { fee_iqd: 6000, eta_hours: 48 }, rates: { BG: { fee_iqd: 4000, eta_hours: 6 } } } },
      SMALL,
    );
    expect(s.kind).toBe("varies");
    expect(s.fee).toEqual({ min: 4000, max: 6000 });
    expect(s.eta_hours).toEqual({ min: 6, max: 48 });
  });

  it("does not call overrides-only 'flat': the other governorates pay the legacy fee", () => {
    // Every override says 10,000, but with no default rate the remaining
    // governorates fall back to the platform's flat 5,000 — so it varies.
    const s = summarizeDelivery({ shipping: { rates: { BG: { fee_iqd: 10000 }, BA: { fee_iqd: 10000 } } } }, SMALL);
    expect(s.kind).toBe("varies");
    expect(s.fee).toEqual({ min: FLAT_DELIVERY_FEE_IQD, max: 10000 });
  });

  it("prices the basket it is given: past a shared threshold delivery is free everywhere", () => {
    const s = summarizeDelivery(
      { shipping: { default_rate: { fee_iqd: 5000, free_threshold_iqd: 50000 } } },
      { subtotalIqd: 60000, itemCount: 2 },
    );
    expect(s).toMatchObject({ kind: "flat", fee: { min: 0, max: 0 } });
  });

  it("varies when only some governorates have crossed their threshold", () => {
    const s = summarizeDelivery(
      { shipping: { default_rate: { fee_iqd: 5000 }, rates: { BG: { fee_iqd: 5000, free_threshold_iqd: 50000 } } } },
      { subtotalIqd: 60000, itemCount: 1 },
    );
    expect(s).toMatchObject({ kind: "varies", fee: { min: 0, max: 5000 } });
  });

  it("only states a free threshold when every governorate agrees on it", () => {
    expect(
      summarizeDelivery(
        {
          shipping: {
            default_rate: { fee_iqd: 5000, free_threshold_iqd: 75000 },
            rates: { BG: { fee_iqd: 5000, free_threshold_iqd: 50000 } },
          },
        },
        SMALL,
      ).free_threshold_iqd,
    ).toBeNull();
    expect(
      summarizeDelivery(
        { shipping: { default_rate: { fee_iqd: 5000, free_threshold_iqd: 75000 }, rates: { BG: { fee_iqd: 5000 } } } },
        SMALL,
      ).free_threshold_iqd,
    ).toBeNull();
  });

  it("never invents an ETA, nor states one that some governorates lack", () => {
    expect(summarizeDelivery({ shipping: { default_rate: { fee_iqd: 5000 } } }, SMALL).eta_hours).toBeNull();
    expect(
      summarizeDelivery({ shipping: { rates: { BG: { fee_iqd: 5000, eta_hours: 6 } } } }, SMALL).eta_hours,
    ).toBeNull();
  });

  it("always agrees with computeDeliveryFee, governorate by governorate", () => {
    // The point of the summary: what the PDP states before a governorate is
    // picked is a range the checkout cannot fall outside of, and "flat"
    // means the checkout charges exactly that number wherever they live.
    const configs: Array<GovernorateShippingConfig | undefined> = [
      undefined,
      { default_rate: { fee_iqd: 0 } },
      { default_rate: { fee_iqd: 7000, free_threshold_iqd: 40000 } },
      { rates: { BG: { fee_iqd: 3000 } } },
      { default_rate: { fee_iqd: 6000 }, rates: { BG: { fee_iqd: 4000, free_threshold_iqd: 20000 } } },
      { default_rate: { fee_iqd: 5000 }, rates: { BG: { fee_iqd: Number.NaN } } },
    ];
    for (const shipping of configs) {
      for (const subtotal of [1000, 25000, 45000, 90000]) {
        const s = summarizeDelivery({ shipping }, { subtotalIqd: subtotal, itemCount: 1 });
        for (const g of IRAQ_GOVERNORATES) {
          const fee = computeDeliveryFee(subtotal, 1, { shipping, governorate: g.code });
          expect(fee).toBeGreaterThanOrEqual(s.fee.min);
          expect(fee).toBeLessThanOrEqual(s.fee.max);
          if (s.kind !== "varies") expect(fee).toBe(s.fee.min);
        }
      }
    }
  });
});

describe("summarizeDelivery — the delivery time it states", () => {
  it("rounds the rates' times up the way the shipping policy says them", () => {
    const odd = { default_rate: { fee_iqd: 5000, eta_hours: 30 }, rates: { BG: { fee_iqd: 5000, eta_hours: 5.5 } } };
    expect(summarizeDelivery({ shipping: odd }, SMALL).eta_hours).toEqual({ min: 6, max: 48 });
  });

  it("states the store-wide times the shop set, ahead of the times on its rates", () => {
    const shipping = { default_rate: { fee_iqd: 5000, eta_hours: 24 }, rates: { BA: { fee_iqd: 6000, eta_hours: 6 } } };
    const s = summarizeDelivery({ shipping, delivery_promise: { baghdad_hours: 12, provinces_hours: 72 } }, SMALL);
    expect(s.eta_hours).toEqual({ min: 12, max: 72 });
    // The fee is the rates' alone.
    expect(s.fee).toEqual({ min: 5000, max: 6000 });
  });

  it("states no range while the store-wide time leaves some governorates without one", () => {
    const shipping = { default_rate: { fee_iqd: 5000, eta_hours: 24 } };
    expect(summarizeDelivery({ shipping, delivery_promise: { baghdad_hours: 12 } }, SMALL).eta_hours).toBeNull();
    expect(summarizeDelivery({ shipping, delivery_promise: { provinces_hours: 48 } }, SMALL).eta_hours).toBeNull();
  });
});

describe("quoteDelivery: the delivery line before and after a governorate is chosen", () => {
  // The delivery screen's per-governorate answer with the default fee box
  // left empty: every governorate has its own 5,000 and there is no default.
  const OWN_RATE_EVERYWHERE: GovernorateShippingConfig = {
    rates: Object.fromEntries(IRAQ_GOVERNORATES.map((g) => [g.code, { fee_iqd: 5000 }])),
  };
  const BIG = { subtotalIqd: 128_500, itemCount: 2 };

  it("states the fee every governorate pays, however big the basket", () => {
    expect(quoteDelivery({ shipping: OWN_RATE_EVERYWHERE }, BIG, null)).toEqual({ known: true, fee_iqd: 5000 });
  });

  it("says free only when every governorate is free for this basket", () => {
    expect(quoteDelivery({ shipping: { default_rate: { fee_iqd: 5000, free_threshold_iqd: 75_000 } } }, BIG, null)).toEqual({ known: true, fee_iqd: 0 });
    expect(quoteDelivery(undefined, BIG, null)).toEqual({ known: true, fee_iqd: FLAT_DELIVERY_FEE_IQD });
    expect(quoteDelivery({ shipping: { default_rate: { fee_iqd: 0 } } }, SMALL, undefined)).toEqual({ known: true, fee_iqd: 0 });
    expect(quoteDelivery(undefined, SMALL, null)).toEqual({ known: true, fee_iqd: FLAT_DELIVERY_FEE_IQD });
  });

  it("gives the range, and no fee, while governorates pay differently and none is chosen", () => {
    // Baghdad pays its own 3,000; the rest fall to the platform's fee.
    expect(quoteDelivery({ shipping: { rates: { BG: { fee_iqd: 3000 } } } }, BIG, null)).toEqual({
      known: false,
      range: { min: 3000, max: FLAT_DELIVERY_FEE_IQD },
    });
    expect(quoteDelivery({ shipping: { default_rate: { fee_iqd: 6000 }, rates: { BG: { fee_iqd: 4000 } } } }, SMALL, null)).toEqual({
      known: false,
      range: { min: 4000, max: 6000 },
    });
  });

  it("gives the chosen governorate's fee once one is chosen", () => {
    const shipping: GovernorateShippingConfig = { default_rate: { fee_iqd: 6000 }, rates: { BG: { fee_iqd: 4000 } } };
    expect(quoteDelivery({ shipping }, SMALL, "BG")).toEqual({ known: true, fee_iqd: 4000 });
    expect(quoteDelivery({ shipping }, SMALL, "BA")).toEqual({ known: true, fee_iqd: 6000 });
    expect(quoteDelivery({ shipping: { rates: { BG: { fee_iqd: 3000 } } } }, BIG, "BA")).toEqual({ known: true, fee_iqd: FLAT_DELIVERY_FEE_IQD });
  });

  it("takes the store-wide delivery time out of the fee: the fee is the rates' alone", () => {
    const settings = { shipping: { default_rate: { fee_iqd: 5000, eta_hours: 24 } }, delivery_promise: { baghdad_hours: 12 } };
    expect(quoteDelivery(settings, SMALL, null)).toEqual({ known: true, fee_iqd: 5000 });
  });
});
