// @vitest-environment jsdom
// Shipped copy: every store keeps the words its template was seeded with,
// so the thank-you page, the checkout callout and the order summary read
// the platform's old words as today's at render time, one language at a
// time, while text the merchant wrote shows as stored. The door check
// (open the parcel before paying) is said only by a shop that allows it.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { RETIRED_POLICY_BODIES, RETIRED_POLICY_HEADINGS } from "@scheniders/shared/policy-pages";
import { currentCopy, withShippedCopy } from "./helpers/shipped-copy";
import policy_content from "./policy_content";
import { getSection } from "./_registry";
import cart_line_items from "./cart_line_items";
import cart_summary from "./cart_summary";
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
  IRAQ_DRAFT_CART_LINES_BASE,
  IRAQ_DRAFT_CART_SUMMARY_BASE,
  IRAQ_DRAFT_CHECKOUT_FORM_BASE,
  IRAQ_DRAFT_CONFIRMATION_BASE,
  IRAQ_DRAFT_ORDER_SUMMARY_BASE,
  pageCtx,
} from "./_cart-checkout-fixtures";
import { mountInStore, withCart } from "./_cart-checkout-test-utils";
import { RenderSection } from "./RenderSection";
import type { Tenant } from "./types";
import type { LocaleCode } from "@scheniders/shared";

type Step = ThankYouProps["steps"][number];

const CHANGE = { was: { ar: "قديم", en: "Old" }, now: { ar: "جديد", en: "New" } };

/** An item the platform seeded and no longer ships at all. */
const SEEDED_PILL = { label_i18n: { ar: "بائع موثّق", en: "Verified seller" } };
const RETIRING = { retired: { pills: [SEEDED_PILL] } };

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

  it("reads copy seeded in Arabic-Indic digits, as stores seeded before 16 Nov 2026 hold it, as the same seeded words", () => {
    const change = { was: { ar: "خلال 3 أيام", en: "Within 3 days" }, now: { ar: "راسلنا", en: "Message us" } };
    expect(currentCopy({ ar: "خلال ٣ أيام", en: "Within 3 days" }, [change])).toEqual({ ar: "راسلنا", en: "Message us" });
    expect(currentCopy({ ar: "خلال ۳ أيام" }, [change])).toEqual({ ar: "راسلنا" });
    // Other words around the same digits are the merchant's.
    const own = { ar: "خلال ٣ أيام عمل" };
    expect(currentCopy(own, [change])).toBe(own);
  });

  it("keeps Sorani the merchant added beside the old Arabic", () => {
    expect(currentCopy({ ar: "قديم", ku: "هی خۆم" }, [CHANGE])).toEqual({ ar: "جديد", ku: "هی خۆم" });
  });

  it("reads a line retired to nothing as unset, and an absent field as absent", () => {
    expect(currentCopy({ ar: "قديم", en: "Old" }, [{ was: CHANGE.was, now: undefined }])).toEqual({});
    expect(currentCopy(undefined, [CHANGE])).toBeUndefined();
  });
});

describe("withShippedCopy", () => {
  const COPY = { fields: { title_i18n: [CHANGE] }, items: { steps: { label_i18n: [CHANGE] } } };

  it("reads shipped copy as today's words in fields and in a list's items", () => {
    const stored = { title_i18n: { ar: "قديم" }, steps: [{ label_i18n: { en: "Old" } }, { label_i18n: { ar: "كلامي" } }], size: 3 };
    expect(withShippedCopy(stored, COPY)).toEqual({
      title_i18n: { ar: "جديد" },
      steps: [{ label_i18n: { en: "New" } }, { label_i18n: { ar: "كلامي" } }],
      size: 3,
    });
  });

  it("hands back a base with nothing to rewrite as the very object stored", () => {
    const stored = { title_i18n: { ar: "كلامي" }, steps: [{ label_i18n: { ar: "كلامي" } }] };
    expect(withShippedCopy(stored, COPY)).toBe(stored);
  });

  it("is safe on stored data of any shape: the editor hands over a base not yet validated", () => {
    for (const odd of [null, undefined, "text", 7, [], {}, { title_i18n: "قديم", steps: "none" }, { title_i18n: { ar: 5 }, steps: [null, 3] }]) {
      expect(withShippedCopy(odd, COPY)).toBe(odd);
      expect(withShippedCopy(odd, RETIRING)).toBe(odd);
    }
  });
});

describe("withShippedCopy — an item no longer shipped", () => {
  const seeded = { icon: "storefront", ...SEEDED_PILL };
  const own = { icon: "star", label_i18n: { ar: "كلامي", en: "Mine" } };

  it("is gone from the end of the list", () => {
    expect(withShippedCopy({ pills: [own, seeded], size: 3 }, RETIRING)).toEqual({ pills: [own], size: 3 });
    expect(withShippedCopy({ pills: [seeded, { ...seeded, icon: "verified" }] }, RETIRING)).toEqual({ pills: [] });
  });

  it("keeps its place, with no text, before an item of the merchant's, so no item they can edit moves", () => {
    // The preview's inline editing names an item by its index in the stored list.
    const shown = withShippedCopy({ pills: [seeded, own] }, RETIRING);
    expect(shown).toEqual({ pills: [{ icon: "storefront", label_i18n: {} }, own] });
    expect(shown.pills[1]).toBe(own);
  });

  it("goes one language at a time: an item whose Arabic the merchant rewrote stays, with their Arabic", () => {
    const rewritten = { icon: "storefront", label_i18n: { ar: "بائع معتمد", en: "Verified seller" } };
    expect(withShippedCopy({ pills: [rewritten] }, RETIRING)).toEqual({
      pills: [{ icon: "storefront", label_i18n: { ar: "بائع معتمد" } }],
    });
  });

  it("matches text the way the merchant sees it, spaces aside", () => {
    expect(withShippedCopy({ pills: [{ label_i18n: { ar: " بائع موثّق\n" } }] }, RETIRING)).toEqual({ pills: [] });
  });

  it("hands back a list with nothing retired as the very object, and reads the same twice", () => {
    const stored = { pills: [own, { icon: "x", label_i18n: {} }] };
    expect(withShippedCopy(stored, RETIRING)).toBe(stored);
    const once = withShippedCopy({ pills: [seeded, own, seeded] }, RETIRING);
    expect(withShippedCopy(once, RETIRING)).toBe(once);
  });
});

describe("the section definitions read stored props the way their renders do", () => {
  it("each rewritten section carries its withCurrentCopy", () => {
    expect(order_confirmation.withCurrentCopy).toBe(withCurrentThankYouCopy);
    expect(checkout_form.withCurrentCopy).toBe(withCurrentCheckoutCopy);
    expect(checkout_order_summary.withCurrentCopy).toBe(withCurrentCheckoutSummaryCopy);
    expect(policy_content.withCurrentCopy).toBeTypeOf("function");
  });

  it("a thank-you base missing its steps, as an old store may hold it, still reads", () => {
    // Through the registry, as the editor calls it: on a stored base whose
    // shape nothing has checked yet.
    const read = getSection("order_confirmation")?.withCurrentCopy;
    const partial = Object.fromEntries(
      Object.entries({ ...order_confirmation.defaultProps, ...RETIRED_THANK_YOU_COPY }).filter(([key]) => key !== "steps"),
    );
    const shown = read?.(partial);
    expect(shown).toMatchObject({ eyebrow_i18n: THANK_YOU_COPY.eyebrow_i18n });
    expect(shown).not.toHaveProperty("steps");
  });

  it("a policy page reads the «سياستنا» copy every store was seeded with as no text, and keeps the merchant's", () => {
    const read = policy_content.withCurrentCopy;
    if (!read) throw new Error("policy_content has no withCurrentCopy");
    const seeded = {
      ...policy_content.defaultProps,
      heading_i18n: { ar: RETIRED_POLICY_HEADINGS[0], en: RETIRED_POLICY_HEADINGS[1] },
      body_md_i18n: { ar: RETIRED_POLICY_BODIES[0], en: "نرجع المبلغ خلال 3 أيام." },
    };
    expect(read(seeded)).toEqual({ ...seeded, heading_i18n: {}, body_md_i18n: { en: "نرجع المبلغ خلال 3 أيام." } });
    const own = { ...policy_content.defaultProps, heading_i18n: { ar: "الإرجاع" }, body_md_i18n: { ar: "خلال 3 أيام." } };
    expect(read(own)).toBe(own);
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
    expect(text).toContain("راح نتواصل وياك حتى نأكد طلبك");
    expect(text).toContain("ما تدفع شي هسه، تدفع للمندوب لما يوصلك الطلب.");
    expect(text).not.toContain("سنتصل بك");
  });

  it("shows none of the pills every store was seeded with, and a pill the merchant wrote as written", () => {
    const seededPills = [
      { label_i18n: { en: "Secure order", ar: "طلب آمن" }, icon: "verified_user" },
      { label_i18n: { en: "Verified seller", ar: "بائع موثّق" }, icon: "storefront" },
    ];
    const seeded = checkoutText({ ...IRAQ_DRAFT_CHECKOUT_FORM_BASE, trust_pills: seededPills }, withDoorCheck(undefined));
    expect(seeded.text).not.toMatch(/طلب آمن|بائع موثّق/);
    cleanup();
    const own = { label_i18n: { ar: "نغلّف كل طلب بكيس مختوم" }, icon: "inventory_2" };
    const { text } = checkoutText(
      { ...IRAQ_DRAFT_CHECKOUT_FORM_BASE, trust_pills: [...seededPills, own] },
      withDoorCheck(undefined),
    );
    expect(text).toContain("نغلّف كل طلب بكيس مختوم");
    expect(text).not.toMatch(/طلب آمن|بائع موثّق/);
    // Where the seeded pills stood, no pill without words.
    expect(text).not.toMatch(/verified_user|storefront/);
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
    for (const words of ["طلبك وصلنا", "شكراً على طلبك", "راح نتواصل وياك على رقمك حتى نأكد الطلب والعنوان قبل ما يطلع.", "شنو يصير هسه؟", "تدفع نقداً للمندوب، وما تدفع شي قبلها.", "راسلنا واتساب"]) {
      expect(text).toContain(words);
    }
    for (const old of ["تم استلام طلبك", "سنتصل بك", "ماذا يحدث الآن", "افحص طلبك", "تواصل معنا عبر واتساب"]) {
      expect(text).not.toContain(old);
    }
    // The merchant's own delivery time stays as written.
    expect(text).toContain("خلال ٢٤ ساعة من تثبيت الطلب");
  });
});

describe("the cart a shopper sees", () => {
  /** A cart section as the store renders it from its stored base. */
  function cartPage(section: { type: string }, base: Record<string, unknown>, locale: LocaleCode = "ar"): string {
    const { runtime, ...renderCtx } = pageCtx("cart", locale);
    const instance = { id: section.type, type: section.type, enabled: true, base };
    return mountInStore(<RenderSection instance={instance} runtime={runtime} renderCtx={renderCtx} />).container.textContent ?? "";
  }

  it("an empty cart seeded with the old message says «ماكو شي بسلتك.», one language at a time", () => {
    withCart([]);
    const ar = cartPage(cart_line_items, IRAQ_DRAFT_CART_LINES_BASE);
    expect(ar).toContain("ماكو شي بسلتك.");
    expect(ar).not.toContain("سلتك فارغة");
    cleanup();
    expect(cartPage(cart_line_items, IRAQ_DRAFT_CART_LINES_BASE, "en")).toContain("Your cart is empty.");
    cleanup();
    const own = { ...IRAQ_DRAFT_CART_LINES_BASE, empty_state_message_i18n: { ...IRAQ_DRAFT_CART_LINES_BASE.empty_state_message_i18n, ar: "سلتك تنتظرك!" } };
    expect(cartPage(cart_line_items, own)).toContain("سلتك تنتظرك!");
  });

  it("takes a piece out with «شيل»", () => {
    withCart(IRAQ_CART);
    const text = cartPage(cart_line_items, IRAQ_DRAFT_CART_LINES_BASE);
    expect(text).toContain("شيل");
    expect(text).not.toContain("إزالة");
  });

  it("a checkout button seeded as «متابعة الدفع» says «كمّل طلبك», over the cash line, and a merchant's own label stays", () => {
    withCart(IRAQ_CART);
    const seeded = cartPage(cart_summary, IRAQ_DRAFT_CART_SUMMARY_BASE);
    expect(seeded).toContain("كمّل طلبك");
    expect(seeded).not.toContain("متابعة الدفع");
    expect(seeded).toContain("تدفع نقداً للمندوب، وما تدفع شي قبلها.");
    expect(seeded).not.toMatch(/متاح|مسبق/);
    cleanup();
    const own = { ...IRAQ_DRAFT_CART_SUMMARY_BASE, checkout_label_i18n: { ar: "روح للطلب", en: "Continue to checkout" } };
    expect(cartPage(cart_summary, own)).toContain("روح للطلب");
    cleanup();
    expect(cartPage(cart_summary, IRAQ_DRAFT_CART_SUMMARY_BASE, "en")).toContain("Finish your order");
  });
});
