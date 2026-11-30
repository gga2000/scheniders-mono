// delivery_promise: every promise on the card is the store's, decided by
// its settings with the shared rules (@scheniders/shared/service-promises).
// The times the merchant entered are the truth, the section's own hours
// only the fallback, and a time nobody set is not said. The door-check
// line follows the one door-check slot rule.

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StoreBaseProvider } from "./helpers/store-context";
import delivery_promise from "./delivery_promise";
import type { SectionRenderContext } from "./_types";

type Props = typeof delivery_promise.defaultProps;

function render(commerce: Record<string, unknown> | undefined, props: Partial<Props> = {}, governorate?: string): string {
  return renderToStaticMarkup(
    React.createElement(
      StoreBaseProvider,
      { base: "", children: null },
      React.createElement(delivery_promise.render, {
        props: { ...delivery_promise.defaultProps, ...props },
        ctx: {
          tenant: {
            id: "t1",
            business_name: "متجر",
            store_config_v2: commerce === undefined ? null : { commerce },
          } as never,
          runtime: {
            page_id: "home" as const,
            breakpoint: "mobile" as const,
            locale: "ar" as const,
            audience_segments: [],
            ab_test_arms: {},
            now: new Date("2026-09-10T00:00:00Z"),
            governorate,
          },
          products: [],
          categories: [],
        } as SectionRenderContext,
      }),
    ),
  );
}

/** How many time cards (Baghdad, the other governorates) the card shows. */
function timeCards(html: string): number {
  return [...html.matchAll(/font-display font-black text-3xl uppercase/g)].length;
}

describe("delivery_promise — the times", () => {
  it("says no time when nobody set one: no time card, the governorates still listed", () => {
    const html = render(undefined);
    expect(timeCards(html)).toBe(0);
    expect(html).not.toContain("ساعات");
    expect(html).not.toContain("يومين");
    // The section's own list, localised by the section — so Arabic here.
    expect(html).toContain("بغداد");
    expect(html).toContain("أربيل");
  });

  it("says no time for a store that set fees and no times", () => {
    const html = render({ shipping: { default_rate: { fee_iqd: 5000 } } });
    expect(timeCards(html)).toBe(0);
  });

  it("shows the times the merchant entered on the rates, rounded up as the policy rounds them", () => {
    const html = render({
      shipping: {
        default_rate: { fee_iqd: 5000, eta_hours: 70 },
        rates: { BG: { fee_iqd: 5000, eta_hours: 12 } },
      },
    });
    expect(timeCards(html)).toBe(2);
    expect(html).toContain("12 ساعة");
    expect(html).toContain("3 أيام"); // 70 hours never reads as sooner than set
  });

  it("falls back to the store-wide promise when no rate carries a time", () => {
    const html = render({ delivery_promise: { baghdad_hours: 24, provinces_hours: 48 } });
    expect(timeCards(html)).toBe(2);
    expect(html).toContain("يوم واحد");
    expect(html).toContain("يومين");
  });

  it("says no provinces time unless every province has one; the section's own time is the fallback", () => {
    const shipping = { rates: { BG: { fee_iqd: 4000, eta_hours: 12 }, BA: { fee_iqd: 6000, eta_hours: 96 } } };
    const html = render({ shipping });
    expect(timeCards(html)).toBe(1);
    expect(html).toContain("12 ساعة");
    expect(html).not.toContain("4 أيام"); // BA's 96h is not the provinces' time
    const own = render({ shipping }, { own_provinces_hours: 72 });
    expect(timeCards(own)).toBe(2);
    expect(own).toContain("3 أيام");
  });

  it("shows the merchant's own hours when the settings carry none", () => {
    const html = render(undefined, { own_baghdad_hours: 30, own_provinces_hours: 72 });
    expect(html).toContain("يومين"); // 30 hours rounds up to two days, as the policy says it
    expect(html).not.toContain("30 ساعة");
    expect(html).toContain("3 أيام");
    expect(timeCards(html)).toBe(2);
  });

  it("shows 6 and 48 hours the merchant typed: only the old seeded fields read as unset", () => {
    const typed = delivery_promise.withCurrentCopy?.({ ...delivery_promise.defaultProps, own_baghdad_hours: 6, own_provinces_hours: 48 });
    const html = render(undefined, typed);
    expect(timeCards(html)).toBe(2);
    expect(html).toContain("6 ساعات");
    expect(html).toContain("يومين");
  });
});

describe("delivery_promise — the governorates", () => {
  it("covers every governorate when there is a default rate", () => {
    const html = render({ shipping: { default_rate: { fee_iqd: 5000 } } });
    // Localised names from the shared list, not the section's English defaults.
    expect(html).toContain("بغداد");
    expect(html).toContain("البصرة");
    expect(html).not.toContain("Baghdad");
  });

  it("still covers every governorate when only some have their own rate", () => {
    // The delivery engine prices the rest at the platform's flat fee and the
    // checkout accepts them, so claiming only BG + BA would understate what
    // the store actually delivers to.
    const html = render({ shipping: { rates: { BG: { fee_iqd: 4000 }, BA: { fee_iqd: 6000 } } } });
    expect(html).toContain("بغداد");
    expect(html).toContain("البصرة");
    expect(html).toContain("أربيل");
  });
});

describe("delivery_promise — the door-check line (doorCheckSlot)", () => {
  const ON = { returns_policy: { inspect_before_paying: true } };
  const OFF = { returns_policy: { inspect_before_paying: false } };
  const SEEDED = { ar: "افتح الطلب وتأكد قبل ما تدفع", en: "Open and check your order before you pay" };
  const OWN = "نغلّف كل طلب بكيس مختوم";

  it("left empty: the platform's line while the door check is on, not editable in place", () => {
    const html = render(ON);
    expect(html).toContain("افتح الطلب وتأكد قبل ما تدفع");
    expect(html).not.toContain('data-i18n-field="inspection_text_i18n"');
  });

  it("left empty: nothing while the door check is off or unset", () => {
    expect(render(OFF)).not.toContain("افتح الطلب وتأكد قبل ما تدفع");
    expect(render(undefined)).not.toContain("افتح الطلب وتأكد قبل ما تدفع");
    expect(render(undefined)).not.toContain('data-i18n-field="inspection_text_i18n"');
  });

  it("a line the templates seed shows only while the door check is on", () => {
    expect(render(ON, { inspection_text_i18n: SEEDED })).toContain(
      'data-i18n-field="inspection_text_i18n"',
    );
    expect(render(OFF, { inspection_text_i18n: SEEDED })).not.toContain("افتح الطلب وتأكد قبل ما تدفع");
    expect(render(undefined, { inspection_text_i18n: SEEDED })).not.toContain("افتح الطلب وتأكد قبل ما تدفع");
  });

  it("the merchant's own words show as written, on or off", () => {
    for (const commerce of [ON, OFF, undefined]) {
      const html = render(commerce, { inspection_text_i18n: { ar: OWN } });
      expect(html).toContain(OWN);
      expect(html).toContain('data-i18n-field="inspection_text_i18n"');
    }
  });
});
