// =====================================================================
// A shared section's defaults must not assert a merchant fact
// =====================================================================
// defaultProps render for any store that drops a section in without
// editing it. A promise written here is published on that merchant's behalf
// without them ever making it — and one live store was doing exactly that
// on its CHECKOUT page, where the customer decides to buy:
//
//   "ضمان سنة"               a one-year warranty, on perfume
//   "توصيل بغداد بنفس اليوم"  same-day, where the FAQ says 24 hours
//   "إرجاع مجاني"             free returns, where the policy excludes
//                            promotional goods — 42 of 43 products
//
// Only two things are safe to assert: the checkout is cash on delivery,
// and the platform serves Iraq. Speed, warranty, and the cost of a return
// belong to the merchant, because only they know whether they are true.
// =====================================================================

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import checkout_form from "./checkout_form";
import checkout_order_summary from "./checkout_order_summary";
import order_confirmation from "./order_confirmation";
import pdp_buy_box from "./pdp_buy_box";
import { CHECKOUT_CALLOUT_COPY, RETIRED_CHECKOUT_COPY } from "./checkout_form.copy";
import { RETIRED_THANK_YOU_COPY, RETIRED_THANK_YOU_STEPS, THANK_YOU_COPY } from "./order_confirmation.copy";
import type { SectionDefinition } from "./_types";
import type { Product, Tenant } from "./types";

const SECTIONS = [
  "trust_strip",
  "feature_grid",
  "trust_badge_row",
  "pillars_grid",
  "marquee_strip",
] as const;

/** Claims about speed, warranty, or the price of a return. */
const FORBIDDEN: { pattern: RegExp; why: string }[] = [
  { pattern: /same[- ]day/i, why: "a delivery speed this package cannot know" },
  { pattern: /بنفس اليوم/, why: "a delivery speed this package cannot know" },
  { pattern: /\b\d+-year warranty\b/i, why: "a warranty term nobody promised" },
  { pattern: /ضمان سنة/, why: "a warranty term nobody promised" },
  { pattern: /free returns/i, why: "a returns policy this package cannot know" },
  { pattern: /إرجاع مجاني/, why: "a returns policy this package cannot know" },
  { pattern: /free (?:delivery|shipping)/i, why: "a shipping price the engine decides per governorate" },
  { pattern: /توصيل مجاني/, why: "a shipping price the engine decides per governorate" },
];

function defaultsBlock(section: string): string {
  const src = readFileSync(
    new URL(`./${section}.tsx`, import.meta.url),
    "utf8",
  );
  const start = src.indexOf("const defaultProps");
  if (start === -1) return "";
  // Up to the next top-level declaration — enough to cover the literal.
  const end = src.indexOf("\nfunction ", start);
  return src.slice(start, end === -1 ? start + 4000 : end);
}

describe("section defaults make no promise the merchant did not", () => {
  for (const section of SECTIONS) {
    it(`${section} asserts nothing about speed, warranty or returns`, () => {
      const block = defaultsBlock(section);
      for (const { pattern, why } of FORBIDDEN) {
        expect(
          pattern.test(block),
          `${section} defaultProps contains ${pattern} — ${why}`,
        ).toBe(false);
      }
    });
  }
});

/** Opening the parcel before paying is the merchant's to allow
 *  (commerce.returns_policy.inspect_before_paying). Every store was once
 *  seeded with it on the checkout and the thank-you page; their defaults
 *  never promise it to every shopper again. */
const DOOR_CHECK: RegExp[] = [/فحص/, /inspect/i, /then pay/i];

describe("checkout and thank-you defaults promise no door check", () => {
  for (const definition of [checkout_form, checkout_order_summary, order_confirmation]) {
    it(`${definition.type} never tells the shopper to inspect before paying`, () => {
      const text = JSON.stringify(definition.defaultProps);
      for (const pattern of DOOR_CHECK) {
        expect(pattern.test(text), `${definition.type} defaultProps matches ${pattern}`).toBe(false);
      }
    });
  }
});

/** How the shop confirms is not the same everywhere: a shop with WhatsApp
 *  auto-send confirms by a WhatsApp message, the others mostly call. The
 *  checkout and thank-you defaults, and what they show a store still
 *  holding the old seeded copy («سنتصل بك…»), promise a confirmation on
 *  the shopper's number without naming a channel. */
const CALL_PROMISE: RegExp[] = [/نتصل بيك|نتصل بك|سنتصل/, /we(?:'ll)? call/i];

/** A section's props as shoppers read them (its withCurrentCopy). */
function asShown<P>(definition: SectionDefinition<P>, props: P): P {
  return definition.withCurrentCopy ? definition.withCurrentCopy(props) : props;
}

function expectNoCallPromise<P>(definition: SectionDefinition<P>): void {
  for (const text of [JSON.stringify(definition.defaultProps), JSON.stringify(asShown(definition, definition.defaultProps))]) {
    for (const pattern of CALL_PROMISE) {
      expect(pattern.test(text), `${definition.type} matches ${pattern}`).toBe(false);
    }
  }
}

describe("checkout and thank-you defaults name no confirmation channel", () => {
  it("checkout_form promises a confirmation, not a call", () => expectNoCallPromise(checkout_form));
  it("order_confirmation promises a confirmation, not a call", () => expectNoCallPromise(order_confirmation));

  it("reads the old seeded call promise as today's words", () => {
    const seeded = {
      ...order_confirmation.defaultProps,
      call_promise_i18n: RETIRED_THANK_YOU_COPY.call_promise_i18n,
      steps: RETIRED_THANK_YOU_STEPS,
    };
    const shown = asShown(order_confirmation, seeded);
    for (const pattern of CALL_PROMISE) expect(pattern.test(JSON.stringify(shown))).toBe(false);
    expect(shown.call_promise_i18n).toEqual(THANK_YOU_COPY.call_promise_i18n);
    const checkout = { ...checkout_form.defaultProps, call_promise_i18n: RETIRED_CHECKOUT_COPY.call_promise_i18n };
    expect(asShown(checkout_form, checkout).call_promise_i18n).toEqual(CHECKOUT_CALLOUT_COPY.call_promise_i18n);
  });
});

/** The product page's buy box carries the door check in its COD card, not
 *  in its defaults, so it is checked as shoppers see it. */
describe("the buy box promises the door check only while the shop allows it", () => {
  const product: Product = {
    id: "11111111-1111-4111-8111-111111111111",
    name: "عطر",
    price: 25000,
    stock_quantity: 10,
    reserved_quantity: 0,
    is_archived: false,
  };
  const tenant = (inspect: boolean | undefined): Tenant => ({
    id: "77777777-7777-4777-8777-777777777777",
    business_name: "متجر",
    slug: "shop",
    status: "active",
    branding: {},
    store_config_v2: {
      enabled_locales: ["ar", "en"],
      ...(inspect === undefined ? {} : { commerce: { returns_policy: { inspect_before_paying: inspect } } }),
    },
  });
  const render = (inspect: boolean | undefined, locale: "ar" | "en"): string =>
    renderToStaticMarkup(
      createElement(pdp_buy_box.render, {
        props: pdp_buy_box.defaultProps,
        ctx: {
          tenant: tenant(inspect),
          runtime: { page_id: "product", breakpoint: "mobile", locale, audience_segments: [], ab_test_arms: {}, now: new Date("2026-11-29T00:00:00Z") },
          products: [],
          categories: [],
          product,
        },
      }),
    );

  for (const locale of ["ar", "en"] as const) {
    it(`says nothing of inspecting before paying when the switch is unset or off (${locale})`, () => {
      for (const inspect of [undefined, false]) {
        const html = render(inspect, locale);
        // The COD card itself still shows.
        expect(html).toContain(locale === "ar" ? "الدفع عند الاستلام" : "Pay cash on delivery");
        for (const pattern of DOOR_CHECK) {
          expect(pattern.test(html), `pdp_buy_box (${locale}, inspect ${String(inspect)}) matches ${pattern}`).toBe(false);
        }
      }
    });
  }

  it("keeps the door-check line for a shop that switched it on", () => {
    expect(render(true, "ar")).toContain("افحص قبل الدفع");
    expect(render(true, "en")).toContain("Inspect before paying");
  });
});
