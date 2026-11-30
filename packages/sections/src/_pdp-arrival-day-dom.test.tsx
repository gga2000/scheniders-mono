// @vitest-environment jsdom
// =====================================================================
// pdp_direct_order express — «الوصول المتوقع» counts from the shop's time
// =====================================================================
// The receipt's expected-arrival row (show_arrival_day) names the day an
// order placed now arrives, from the delivery time the shop set: the
// store-wide time on Delivery fees ahead of the times its rates carry, as
// every other line of the store says it (governorateDeliveryHours). The
// picked governorate's time, else the slowest. The row draws only after
// mount, so it is read in the browser.
// =====================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { GovernorateCode, StoreCommerceConfig } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { writeOrderDraft } from "./helpers/order-draft";
import pdp_direct_order from "./pdp_direct_order";
import { EXPRESS_IRAQ_PDP_PROPS, fixtureTenant, plainProduct, productCtx } from "./_pdp-fixtures";
import type { Tenant } from "./types";

/** Tuesday 3 November 2026, 09:00 in Baghdad. */
const NOW = new Date("2026-11-03T06:00:00Z");

type Settings = Pick<StoreCommerceConfig, "shipping" | "delivery_promise">;

/** The times a shop's rates carried before the store had a setting for them. */
const RATES: Settings = {
  shipping: { default_rate: { fee_iqd: 5000, eta_hours: 24 }, rates: { BA: { fee_iqd: 6000, eta_hours: 6 } } },
};
/** The same shop after it set its times on Delivery fees. */
const BOTH: Settings = { ...RATES, delivery_promise: { baghdad_hours: 12, provinces_hours: 72 } };

function tenant(commerce: Settings): Tenant {
  return { ...fixtureTenant, store_config_v2: { commerce, enabled_locales: ["ar"] } };
}

/** The arrival row's day, with `governorate` already picked when given. */
function arrival(commerce: Settings, governorate?: GovernorateCode): string | null {
  if (governorate) {
    writeOrderDraft(fixtureTenant.id, plainProduct.id, {
      form: { customer_name: "", phone: "", alt_phone: "", governorate_code: governorate, address_details: "" },
      idempotencyKey: null,
      purchaseEventId: null,
    });
  }
  const view = render(
    <StoreBaseProvider base="/s/fixture-store">
      <pdp_direct_order.render
        props={{ ...EXPRESS_IRAQ_PDP_PROPS, show_arrival_day: true }}
        ctx={productCtx(plainProduct, { tenant: tenant(commerce) })}
      />
    </StoreBaseProvider>,
  );
  const day = view.container.querySelector("[data-arrival-day]")?.textContent ?? null;
  cleanup();
  window.sessionStorage.clear();
  return day;
}

beforeEach(() => {
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubGlobal("fbq", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("express «الوصول المتوقع»", () => {
  it("counts from the store-wide time, ahead of the rates' times: the slowest before a governorate is picked", () => {
    expect(arrival(BOTH)).toBe("الجمعة، 6 تشرين الثاني");
  });

  it("counts the picked governorate's store-wide time", () => {
    expect(arrival(BOTH, "BG")).toBe("اليوم، الثلاثاء، 3 تشرين الثاني");
    // Basra's rate said 6 hours; Basra is promised the other governorates' 3 days.
    expect(arrival(BOTH, "BA")).toBe("الجمعة، 6 تشرين الثاني");
  });

  it("without a store-wide time, counts the rates' times as before", () => {
    expect(arrival(RATES)).toBe("باچر، الأربعاء، 4 تشرين الثاني");
    expect(arrival(RATES, "BA")).toBe("اليوم، الثلاثاء، 3 تشرين الثاني");
  });

  it("says no day while the shop set no time", () => {
    expect(arrival({ shipping: { default_rate: { fee_iqd: 5000 } } })).toBeNull();
    expect(arrival({ ...RATES, delivery_promise: { baghdad_hours: 12 } })).toBeNull();
  });
});
