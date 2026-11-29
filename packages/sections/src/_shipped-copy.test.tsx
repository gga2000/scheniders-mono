// @vitest-environment jsdom
// Shipped copy: every store keeps the words its template was seeded with,
// so the thank-you page, the checkout callout and the order summary read
// the platform's old words as today's at render time, one language at a
// time, while text the merchant wrote shows as stored. The door check
// (open the parcel before paying) is said only by a shop that allows it.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { currentCopy } from "./helpers/shipped-copy";
import checkout_form, { type Props as CheckoutFormProps } from "./checkout_form";
import checkout_order_summary from "./checkout_order_summary";
import order_confirmation, { type Props as ThankYouProps } from "./order_confirmation";
import { CHECKOUT_CALLOUT_COPY, RETIRED_CHECKOUT_COPY, withCurrentCheckoutCopy } from "./checkout_form.copy";
import {
  CHECKOUT_SUMMARY_COPY,
  RETIRED_CHECKOUT_SUMMARY_COPY,
  withCurrentCheckoutSummaryCopy,
} from "./checkout_order_summary.copy";
import {
  RETIRED_THANK_YOU_COPY,
  RETIRED_THANK_YOU_STEPS,
  THANK_YOU_COPY,
  THANK_YOU_STEPS,
  withCurrentThankYouCopy,
} from "./order_confirmation.copy";
import {
  IRAQ_CART,
  IRAQ_CHECKOUT_TENANT,
  IRAQ_DRAFT_CHECKOUT_FORM_BASE,
  IRAQ_DRAFT_CONFIRMATION_BASE,
  IRAQ_DRAFT_ORDER_SUMMARY_BASE,
  pageCtx,
} from "./_cart-checkout-fixtures";
import { mountInStore, withCart } from "./_cart-checkout-test-utils";
import type { Tenant } from "./types";

type Step = ThankYouProps["steps"][number];

const CHANGE = { was: { ar: "قديم", en: "Old" }, now: { ar: "جديد", en: "New" } };

describe("currentCopy", () => {
  it("reads the copy a store was seeded with as today's words", () => {
    expect(currentCopy({ ar: "قديم", en: "Old" }, [CHANGE])).toEqual({ ar: "جديد", en: "New" });
  });

  it("matches one language at a time: the merchant's Arabic stays while the English moves on", () => {
    expect(currentCopy({ ar: "كلامي", en: "Old" }, [CHANGE])).toEqual({ ar: "كلامي", en: "New" });
  });

  it("hands back the merchant's own text as the very object they saved", () => {
    const own = { ar: "كلامي", en: "Mine" };
    expect(currentCopy(own, [CHANGE])).toBe(own);
  });

  it("ignores stray spaces around the stored text", () => {
    expect(currentCopy({ ar: " قديم\n" }, [CHANGE])).toEqual({ ar: "جديد" });
  });

  it("keeps Sorani the merchant added beside the old Arabic", () => {
    expect(currentCopy({ ar: "قديم", ku: "هی خۆم" }, [CHANGE])).toEqual({ ar: "جديد", ku: "هی خۆم" });
  });

  it("reads a line retired to nothing as unset, and an absent field as absent", () => {
    expect(currentCopy({ ar: "قديم", en: "Old" }, [{ was: CHANGE.was, now: undefined }])).toEqual({});
    expect(currentCopy(undefined, [CHANGE])).toBeUndefined();
  });
});

const SEEDED_THANK_YOU: ThankYouProps = {
  ...order_confirmation.defaultProps,
  ...RETIRED_THANK_YOU_COPY,
  steps: RETIRED_THANK_YOU_STEPS,
};

function retiredStep(index: number): Step {
  const step = RETIRED_THANK_YOU_STEPS[index];
  if (!step) throw new Error(`no retired step ${index}`);
  return step;
}

describe("withCurrentThankYouCopy", () => {
  it("a store still holding the seeded copy reads today's words, steps included", () => {
    expect(withCurrentThankYouCopy(SEEDED_THANK_YOU)).toEqual({
      ...SEEDED_THANK_YOU,
      ...THANK_YOU_COPY,
      steps: THANK_YOU_STEPS,
    });
  });

  it("keeps every field and step the merchant rewrote", () => {
    const eyebrow = { ar: "وصلنا طلبك يا غالي", en: "Got it!" };
    const step: Step = { title_i18n: { ar: "نغلّفه هدية" }, body_i18n: { ar: "بورق ملوّن." } };
    const next = withCurrentThankYouCopy({ ...SEEDED_THANK_YOU, eyebrow_i18n: eyebrow, steps: [step] });
    expect(next.eyebrow_i18n).toBe(eyebrow);
    expect(next.steps).toEqual([step]);
  });

  it("matches a step by its own text, so a merchant who dropped or reordered steps keeps their order", () => {
    const next = withCurrentThankYouCopy({ ...SEEDED_THANK_YOU, steps: [retiredStep(2), retiredStep(0)] });
    expect(next.steps).toEqual([THANK_YOU_STEPS[2], THANK_YOU_STEPS[0]]);
  });

  it("no step tells every shopper to inspect the order before paying", () => {
    const steps = JSON.stringify(withCurrentThankYouCopy(SEEDED_THANK_YOU).steps);
    expect(steps).not.toMatch(/افحص|فحص|then pay|inspect/i);
  });
});

describe("withCurrentCheckoutCopy and withCurrentCheckoutSummaryCopy", () => {
  const seeded: CheckoutFormProps = { ...checkout_form.defaultProps, ...RETIRED_CHECKOUT_COPY };

  it("the seeded free-inspection line reads as unset; the callout reads today's words", () => {
    const next = withCurrentCheckoutCopy(seeded);
    expect(next.reassurance_text_i18n).toEqual({});
    expect(next.call_promise_i18n).toEqual(CHECKOUT_CALLOUT_COPY.call_promise_i18n);
    expect(next.call_promise_note_i18n).toEqual(CHECKOUT_CALLOUT_COPY.call_promise_note_i18n);
  });

  it("keeps a reassurance the merchant wrote", () => {
    const own = { ar: "كل القطع أصلية", en: "Every piece is original" };
    expect(withCurrentCheckoutCopy({ ...seeded, reassurance_text_i18n: own }).reassurance_text_i18n).toBe(own);
  });

  it("the seeded pay-after-inspection note reads today's cash-on-delivery words", () => {
    const next = withCurrentCheckoutSummaryCopy({
      ...checkout_order_summary.defaultProps,
      ...RETIRED_CHECKOUT_SUMMARY_COPY,
    });
    expect(next.cod_note_i18n).toEqual(CHECKOUT_SUMMARY_COPY.cod_note_i18n);
  });
});

/* ─── The renders a shopper sees ───────────────────────────────────── */

/** The fixture store, with the door check unset, off or on. */
function withDoorCheck(inspect_before_paying: boolean | undefined): Tenant {
  return {
    ...IRAQ_CHECKOUT_TENANT,
    store_config_v2: {
      enabled_locales: ["ar", "en"],
      commerce: {
        ...IRAQ_CHECKOUT_TENANT.store_config_v2?.commerce,
        ...(inspect_before_paying === undefined ? {} : { returns_policy: { inspect_before_paying } }),
      },
    },
  };
}

const DOOR_CHECK = "افتح الطلب وتأكد قبل ما تدفع";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}"))));
  vi.stubGlobal("fbq", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  withCart([]);
});

function checkoutText(props: CheckoutFormProps, tenant: Tenant): { text: string; container: HTMLElement } {
  withCart(IRAQ_CART);
  const Form = checkout_form.render;
  const { container } = mountInStore(<Form props={props} ctx={pageCtx("checkout", "ar", tenant)} />);
  return { text: container.textContent ?? "", container };
}

describe("the checkout a shopper sees", () => {
  it("a store seeded with the free-inspection line promises no door check until the shop allows it", () => {
    for (const unset of [undefined, false]) {
      const { text } = checkoutText(IRAQ_DRAFT_CHECKOUT_FORM_BASE, withDoorCheck(unset));
      expect(text).not.toContain("فحص مجاني");
      expect(text).not.toContain(DOOR_CHECK);
      cleanup();
    }
  });

  it("says the door check when the shop switched it on, not as merchant-written text", () => {
    const { text, container } = checkoutText(IRAQ_DRAFT_CHECKOUT_FORM_BASE, withDoorCheck(true));
    expect(text).toContain(DOOR_CHECK);
    expect(container.querySelector('[data-i18n-field="reassurance_text_i18n"]')).toBeNull();
  });

  it("shows the merchant's own reassurance as they wrote it", () => {
    const own = { ar: "كل القطع أصلية ومضمونة", en: "Every piece is original" };
    const { container } = checkoutText(
      { ...IRAQ_DRAFT_CHECKOUT_FORM_BASE, reassurance_text_i18n: own },
      withDoorCheck(false),
    );
    expect(container.querySelector('[data-i18n-field="reassurance_text_i18n"]')?.textContent).toContain(own.ar);
  });

  it("the seeded call-to-confirm callout speaks today's words", () => {
    const { text } = checkoutText(
      {
        ...IRAQ_DRAFT_CHECKOUT_FORM_BASE,
        call_promise_i18n: RETIRED_CHECKOUT_COPY.call_promise_i18n,
        call_promise_note_i18n: RETIRED_CHECKOUT_COPY.call_promise_note_i18n,
      },
      withDoorCheck(undefined),
    );
    expect(text).toContain("راح نتصل بيك حتى نأكد طلبك");
    expect(text).toContain("ما تدفع شي هسه، تدفع للمندوب لما يوصلك الطلب.");
    expect(text).not.toContain("سنتصل بك");
  });

  it("the order summary seeded with pay-after-inspection says cash on delivery", () => {
    withCart(IRAQ_CART);
    const Summary = checkout_order_summary.render;
    const { container } = mountInStore(
      <Summary props={IRAQ_DRAFT_ORDER_SUMMARY_BASE} ctx={pageCtx("checkout", "ar", withDoorCheck(undefined))} />,
    );
    expect(container.querySelector('[data-i18n-field="cod_note_i18n"]')?.textContent).toContain(
      "تدفع نقداً لما يوصلك الطلب.",
    );
    expect(container.textContent).not.toContain("فحص");
  });
});

describe("the thank-you page a shopper sees", () => {
  it("a store seeded with the old copy thanks the shopper in today's words", () => {
    const Confirmation = order_confirmation.render;
    const { container } = mountInStore(
      <Confirmation
        props={{ ...IRAQ_DRAFT_CONFIRMATION_BASE, show_call_card: false }}
        ctx={pageCtx("checkout_success", "ar", undefined, "SH-0001")}
      />,
    );
    const text = container.textContent ?? "";
    for (const words of ["طلبك وصلنا", "شكراً على طلبك", "راح نتصل بيك حتى نأكد الطلب والعنوان قبل ما يطلع.", "شنو يصير هسه؟", "تدفع نقداً للمندوب، وما تدفع شي قبلها.", "راسلنا واتساب"]) {
      expect(text).toContain(words);
    }
    for (const old of ["تم استلام طلبك", "سنتصل بك", "ماذا يحدث الآن", "افحص طلبك", "تواصل معنا عبر واتساب"]) {
      expect(text).not.toContain(old);
    }
    // The merchant's own delivery time stays as written.
    expect(text).toContain("خلال ٢٤ ساعة من تثبيت الطلب");
  });
});
