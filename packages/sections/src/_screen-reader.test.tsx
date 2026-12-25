// @vitest-environment jsdom
// =====================================================================
// The store by keyboard and screen reader
// =====================================================================
// What axe cannot see, because it reads a still page: where the focus goes
// when the menu opens, when an order is refused and when a deal appears, and
// what is spoken when a total changes.
// =====================================================================

import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import checkout_form from "./checkout_form";
import pdp_direct_order from "./pdp_direct_order";
import site_header from "./site_header";
import { IRAQ_CART } from "./_cart-checkout-fixtures";
import { mountInStore, withCart } from "./_cart-checkout-test-utils";
import {
  EXPRESS_IRAQ_PDP_PROPS,
  SIGNATURE_HEADER_PROPS,
  SIGNATURE_PDP_PROPS,
  plainProduct,
  productCtx,
} from "./_pdp-fixtures";
import type { AnySectionDefinition, SectionRenderContext } from "./_types";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(section: unknown, props: unknown) {
  const Section = (section as AnySectionDefinition).render as ComponentType<{ props: unknown; ctx: SectionRenderContext }>;
  return mountInStore(<Section props={props} ctx={productCtx(plainProduct)} />).container;
}

describe("the header's menu", () => {
  it.each(["solid", "overlay"] as const)("%s: keeps Tab inside, can be closed from inside, gives the focus back", async (surface) => {
    const root = show(site_header, { ...SIGNATURE_HEADER_PROPS, layout: "floating_pill", surface });
    const toggle = root.querySelector<HTMLElement>('button[aria-expanded="false"]');
    if (!toggle) throw new Error("no menu button");
    toggle.focus();
    fireEvent.click(toggle);
    const menu = await screen.findByRole("dialog");
    const items = menu.querySelectorAll<HTMLElement>("a[href], button");
    const last = items[items.length - 1];
    expect(menu.contains(document.activeElement)).toBe(true);

    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0], { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    // The toggle sits outside the dialog, out of a screen reader's reach.
    const close = menu.querySelector<HTMLElement>("[data-menu-close]");
    expect(close?.textContent).toBeTruthy();
    if (close) fireEvent.click(close);
    await waitFor(() => expect(toggle.getAttribute("aria-expanded")).toBe("false"));
    await waitFor(() => expect(document.activeElement).toBe(toggle));
  });
});

describe("checkout with a wrong phone", () => {
  it("puts the cursor in the phone field", () => {
    withCart(IRAQ_CART);
    const root = show(checkout_form, checkout_form.defaultProps);
    const phone = root.querySelector<HTMLInputElement>('input[name="phone"]');
    if (!phone?.form) throw new Error("no phone field");
    // An empty field is asked for before a wrong one.
    for (const field of phone.form.querySelectorAll<HTMLInputElement>("[required]")) {
      fireEvent.change(field, { target: { value: field.name === "governorate" ? "BG" : "الكرادة" } });
    }
    fireEvent.change(phone, { target: { value: "0770" } });
    fireEvent.submit(phone.form);
    expect(phone.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(phone);
  });
});

describe("the order total on the product page", () => {
  it.each([
    ["classic", SIGNATURE_PDP_PROPS],
    ["express", EXPRESS_IRAQ_PDP_PROPS],
  ])("%s: is spoken when the quantity changes", async (_name, props) => {
    const root = show(pdp_direct_order, props);
    const spoken = () => [...root.querySelectorAll('.sr-only[role="status"]')].map((el) => el.textContent).join(" ");
    const before = spoken();
    // Express folds the quantity behind its own line.
    const fold = root.querySelector('button[aria-controls$="-qty-panel"]');
    if (fold) fireEvent.click(fold);
    fireEvent.click(await screen.findByRole("button", { name: "زيادة الكمية" }));
    await waitFor(() => expect(spoken()).not.toBe(before));
    expect(spoken()).toMatch(/د\.ع/);
  });
});
