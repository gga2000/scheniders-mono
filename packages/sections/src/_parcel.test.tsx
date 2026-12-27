// @vitest-environment jsdom
// The thank-you page's parcel (helpers/parcel): on both lead cards, carries the
// order number, is decoration only, and stands closed when motion is off.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import order_confirmation from "./order_confirmation";
import { pageCtx } from "./_cart-checkout-fixtures";

const Confirmation = order_confirmation.render;
const thankYou = (props: Partial<typeof order_confirmation.defaultProps> = {}, order: string | undefined = "SH-0001") =>
  render(<Confirmation props={{ ...order_confirmation.defaultProps, ...props }} ctx={pageCtx("checkout_success", "ar", undefined, order)} />).container;

afterEach(cleanup);

describe("thank-you parcel", () => {
  it.each([["the plain card", {}], ["the call card", { show_call_card: true }]])("opens %s, above the heading, with the order number on it", (_, props) => {
    const page = thankYou(props);
    const parcel = page.querySelector("[data-parcel]");
    expect(parcel?.textContent).toBe("SH-0001");
    expect(parcel?.compareDocumentPosition(page.querySelector("h1")!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("is decoration: hidden from screen readers, and the number is still text of its own", () => {
    const page = thankYou();
    expect(page.querySelector("[data-parcel]")?.getAttribute("aria-hidden")).toBe("true");
    expect(page.querySelector("code")?.textContent).toBe("SH-0001");
  });

  it("has a label as wide as the number, whatever face the shop is set in, that stays on the side it is stuck to", () => {
    const css = readFileSync(join(__dirname, "helpers/parcel.tsx"), "utf8").split("const CSS = `")[1] ?? "";
    const label = css.match(/^\.p-label\{.*$/m)?.[0] ?? "";
    const px = (name: string) => Number(label.match(new RegExp(`[{;]${name}:(\\d+)px`))?.[1]);
    expect(label).not.toMatch(/[{;]width:/);
    expect(px("min-width")).toBeGreaterThan(0);
    expect(px("left") + px("max-width")).toBeLessThan(150);
  });

  it("goes when the merchant hides it", () => {
    expect(thankYou({ hide_parcel: true }).querySelector("[data-parcel]")).toBeNull();
  });

  it("moves only transform and opacity, plays once, and stands still with motion off", () => {
    const css = readFileSync(join(__dirname, "helpers/parcel.tsx"), "utf8").split("const CSS = `")[1];
    const frames = css.match(/@keyframes[^\n]+/g) ?? [];
    expect(frames.length).toBeGreaterThan(8);
    for (const frame of frames) expect(frame.replace(/animation-timing-function:[^;}]+/g, "")).not.toMatch(/[{;](?!opacity|transform)[a-z-]+:/);
    expect(css).not.toContain("infinite");
    expect(css).toContain("prefers-reduced-motion:reduce");
    expect(css).toContain('[data-bk-motion="reduce"]');
  });
});
