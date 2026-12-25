// @vitest-environment jsdom
// =====================================================================
// axe over every store section, filled in, in every layout
// =====================================================================
// Catches what a screen reader cannot use: a control or picture without a
// name, a field without a label, broken lists, aria that means nothing. Two
// checks are off because jsdom draws nothing to measure: colour contrast and
// target size.
//
// A new section or layout is covered by itself. If it renders nothing here,
// add the store data it needs to `_every-section.tsx`.
// =====================================================================

import { describe, expect, it } from "vitest";
import { cleanup, fireEvent, waitFor } from "@testing-library/react";
import axe from "axe-core";
import { BUILTIN_SECTIONS } from "./index";
import { drawInTestBrowser, examplesOf, show } from "./_every-section";
import { EXPRESS_IRAQ_PDP_PROPS, SIGNATURE_HEADER_PROPS, SIGNATURE_PDP_PROPS } from "./_pdp-fixtures";
import { html, mountInStore } from "./_cart-checkout-test-utils";
import type { AnySectionDefinition } from "./_types";
import checkout_form from "./checkout_form";
import pdp_direct_order from "./pdp_direct_order";
import site_header from "./site_header";
import { DealOverlay } from "./post_purchase_offer/deal-view";
import { DEAL_COPY_DEFAULTS } from "./post_purchase_offer/deal-copy";

/** Windows that open later, on their own. The deal window has a test below. */
const OPENS_LATER = new Set(["post_purchase_offer", "exit_intent_offer"]);

async function violations(root: Element = document.body): Promise<string[]> {
  const result = await axe.run(root, {
    runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
    rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false }, "image-redundant-alt": { enabled: true } },
    resultTypes: ["violations"],
    iframes: false,
  });
  return [
    ...result.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 200)}`)),
    ...namesReadTwice(root),
    ...stripsReadTwice(root),
    ...refusedFieldsWithoutReason(root),
  ];
}

const plain = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();

/** A link or button whose photo is named with words already written inside it reads those words twice. */
function namesReadTwice(root: Element): string[] {
  return [...root.querySelectorAll("a, button")]
    .filter((control) => !control.hasAttribute("aria-label") && !control.hasAttribute("aria-labelledby"))
    .flatMap((control) => [...control.querySelectorAll("img")]
      .filter((img) => plain(img.alt) !== "" && plain(control.textContent).includes(plain(img.alt)))
      .map((img) => `photo name read twice: ${img.alt}`));
}

/** A moving strip draws its words again to close the loop; only the first copy is for reading. */
function stripsReadTwice(root: Element): string[] {
  return [...root.querySelectorAll(".animate-marquee")].flatMap((strip) => {
    const words = [...strip.children].filter((copy) => copy.getAttribute("aria-hidden") !== "true").map((copy) => plain(copy.textContent));
    return words.filter((word, i) => word !== "" && words.indexOf(word) !== i).map((word) => `strip read twice: ${word}`);
  });
}

/** A refused field has to carry its reason, or a shopper who comes back to it hears only "invalid". */
function refusedFieldsWithoutReason(root: Element): string[] {
  return [...root.querySelectorAll('input[aria-invalid="true"], select[aria-invalid="true"], textarea[aria-invalid="true"]')]
    .filter((field) => !(field.getAttribute("aria-describedby") ?? "").split(" ").some((id) => id && plain(document.getElementById(id)?.textContent ?? "") !== ""))
    .map((field) => `refused with no reason tied to it: ${field.getAttribute("name")}`);
}

drawInTestBrowser();

describe("every section, filled in, in every layout", () => {
  it.each(BUILTIN_SECTIONS.map((s) => [s.type, s as AnySectionDefinition] as const))("%s", async (type, section) => {
    const found: Record<string, string[]> = {};
    const seen = new Set([""]);
    for (const { label, props } of examplesOf(section)) {
      const container = await show(section, props);
      const markup = html(container);
      // Not every choice changes the page: the same markup is read once.
      if (!seen.has(markup)) {
        seen.add(markup);
        const problems = await violations(container);
        if (section.anchor && !container.querySelector(`#${section.anchor}`)) problems.push(`a link to #${section.anchor} finds nothing`);
        if (problems.length > 0) found[label] = problems;
      }
      cleanup();
    }
    expect(found).toEqual({});
    expect(seen.size > 1).toBe(!OPENS_LATER.has(type));
  }, 30_000);
});

describe("states a shopper brings about", () => {
  const phone = (root: Element) => root.querySelector<HTMLInputElement>('input[name="phone"]');
  const refuse = (root: Element) => {
    const form = phone(root)?.closest("form");
    if (!form) throw new Error("no order form");
    fireEvent.submit(form);
  };

  it.each([
    ["checkout", checkout_form, checkout_form.defaultProps],
    ["product page, classic form", pdp_direct_order, SIGNATURE_PDP_PROPS],
    ["product page, express form", pdp_direct_order, EXPRESS_IRAQ_PDP_PROPS],
  ] as [string, AnySectionDefinition, unknown][])("%s after an empty order is refused", async (_name, section, props) => {
    const root = await show(section, props);
    refuse(root);
    await waitFor(() => expect(phone(root)?.getAttribute("aria-invalid")).toBe("true"));
    expect(await violations(root)).toEqual([]);
  });

  it.each([
    ["home", "car_picker"],
    ["product", "car_check"],
  ])("a car written on the %s page, with its answer", async (_page, type) => {
    window.localStorage.setItem("schn-my-car", JSON.stringify({ name: "كيا سبورتج", year: "2018" }));
    const section = BUILTIN_SECTIONS.find((s) => s.type === type) as AnySectionDefinition;
    const root = await show(section, section.defaultProps);
    expect(root.querySelector("[role=status]")?.textContent).toContain("يركب على كيا سبورتج 2018");
    expect(await violations(root)).toEqual([]);
  });

  it("checkout says why under every field it refused", async () => {
    const root = await show(checkout_form as AnySectionDefinition, checkout_form.defaultProps);
    const form = phone(root)?.form;
    if (!form) throw new Error("no order form");
    // The browser refuses each empty field in turn. Not through a submit:
    // jsdom answers `:invalid`, which the form asks for, by refusing again.
    form.querySelector = () => null;
    for (const field of form.querySelectorAll(":required")) fireEvent.invalid(field);
    const refused = [...root.querySelectorAll('[aria-invalid="true"]')].map((field) => field.getAttribute("name"));
    expect(refused).toEqual(["name", "phone", "governorate", "city", "address"]);
    expect(await violations(root)).toEqual([]);
  });

  it("the header's menu, open", async () => {
    const root = await show(site_header as AnySectionDefinition, SIGNATURE_HEADER_PROPS);
    const opener = root.querySelector<HTMLElement>('button[aria-haspopup="dialog"], button[aria-expanded="false"]');
    if (!opener) throw new Error("no menu button");
    fireEvent.click(opener);
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
    expect(await violations()).toEqual([]);
  });

  it("the deal after an order", async () => {
    const deadline = Date.now() + 9 * 60_000;
    mountInStore(
      <DealOverlay
        offer={{
          kind: "deal",
          product_id: "p",
          name: "انفوي",
          image_url: "https://cdn.example.com/envoy.png",
          base_price: 24000,
          offer_price: 19000,
          compare_at_price: 42000,
          discount_percentage: 21,
          headline: null,
          description: null,
          expires_at: new Date(deadline).toISOString(),
          attributes: [],
          total_if_added: 55750,
        }}
        locale="ar"
        copy={{
          badge: DEAL_COPY_DEFAULTS.deal_badge_i18n.ar,
          eyebrow: DEAL_COPY_DEFAULTS.deal_eyebrow_i18n.ar,
          headline: DEAL_COPY_DEFAULTS.deal_headline_i18n.ar,
          storePriceLabel: DEAL_COPY_DEFAULTS.deal_store_price_label_i18n.ar,
          hookTitle: DEAL_COPY_DEFAULTS.deal_hook_title_i18n.ar,
          acceptLabel: DEAL_COPY_DEFAULTS.deal_accept_label_i18n.ar,
          lastSub: DEAL_COPY_DEFAULTS.deal_last_sub_i18n.ar,
        }}
        deadline={deadline}
        orderTotal={36750}
        screen={{ kind: "main" }}
        busy={false}
        error={null}
        onAccept={() => {}}
        onDecline={() => {}}
        onExpire={() => {}}
        onDone={() => {}}
      />,
    );
    expect(await violations()).toEqual([]);
  });
});
