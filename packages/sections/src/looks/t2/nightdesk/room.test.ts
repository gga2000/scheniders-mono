// @vitest-environment jsdom
// The light a shopper picks on the desk, through the rest of the shop.

import { buildBrandKitVars, EMPTY_BRAND_KIT } from "@scheniders/shared";
import { afterEach, describe, expect, it } from "vitest";
import { NIGHT_CSS } from "./css";
import { shadeIn } from "./light";
import { isShopLit, lightTheShop } from "./room";

const RED = { primary: "#ff5040", secondary: "#2a1114", accent: "#5a1d1f", surface: "#120709", surface_alt: "#211013", ink: "#f8ebe6", success: "#7fd1a2", danger: "#ff8a7a" };
const BLUE = "rgb(65, 77, 255)";
const { documentElement: html } = document;

const vars = (colors: typeof RED) => buildBrandKitVars({ ...EMPTY_BRAND_KIT, colors }, { locale: "ar" }) as Record<string, string>;
const channels = (colour: string) => (colour.startsWith("#") ? (colour.match(/[\da-f]{2}/gi) ?? []).map((part) => parseInt(part, 16)) : (colour.match(/[\d.]+/g) ?? []).map(Number));
const hex = (colour: string) => `#${channels(colour).map((c) => c.toString(16).padStart(2, "0")).join("")}`;

/** The shop's page as the layout sends it, its colours on the element itself. */
function shop(where: HTMLElement = document.body): HTMLElement {
  const root = where.appendChild(document.createElement("div"));
  root.dataset.storeRoot = "";
  for (const [name, value] of Object.entries(vars(RED))) root.style.setProperty(name, String(value));
  return root;
}

afterEach(() => {
  document.body.replaceChildren();
  delete html.dataset.deskLight;
  html.removeAttribute("style");
});

describe("a shop lit from its desk", () => {
  it("takes the light and the words on it, and turns the shades of its own colour", () => {
    shop();
    lightTheShop(BLUE, "#fff");
    expect(isShopLit()).toBe(true);
    expect(html.dataset.deskLight).toBe("dark");
    expect(["light", "words", "surface", "surface-alt"].map((name) => html.style.getPropertyValue(`--desk-${name}`))).toEqual([BLUE, "#fff", shadeIn(RED.surface, RED.primary, BLUE), shadeIn(RED.surface_alt, RED.primary, BLUE)]);
  });

  it("starts from its own colours every time, not from the light before", () => {
    shop();
    lightTheShop(BLUE, "#fff");
    const card = html.style.getPropertyValue("--desk-surface-alt");
    lightTheShop("rgb(0, 229, 31)", "#000");
    lightTheShop(BLUE, "#fff");
    expect(html.style.getPropertyValue("--desk-surface-alt")).toBe(card);
  });

  it("keeps the merchant's colours in the store editor", () => {
    const preview = document.body.appendChild(document.createElement("div"));
    preview.dataset.preview = "true";
    shop(preview);
    lightTheShop(BLUE, "#fff");
    expect(isShopLit()).toBe(false);
  });

  it("leaves no colour behind that a shop in that main colour would not have", () => {
    const lit = new Set([...(/data-desk-light\] \[data-store-root\]\{([^}]*)\}/.exec(NIGHT_CSS)?.[1] ?? "").matchAll(/(--bk-[\w-]+):/g)].map(([, name]) => name));
    expect(lit.size).toBeGreaterThan(20);
    const turned = (colour: string) => hex(shadeIn(colour, RED.primary, BLUE));
    const before = vars(RED);
    const after = vars({ ...RED, primary: hex(BLUE), secondary: turned(RED.secondary), accent: turned(RED.accent), surface: turned(RED.surface), surface_alt: turned(RED.surface_alt) });
    const apart = (name: string) => Math.max(...channels(before[name]).map((c, i) => Math.abs(c - channels(after[name])[i])));
    const left = Object.keys(before).filter((name) => before[name] !== after[name] && !lit.has(name) && apart(name) > 12);
    // The two bands beside the accent's have hues of their own, and a tick stays green.
    expect(left).toEqual(["--bk-decor-b", "--bk-decor-c", "--bk-success-mark-on-paper"]);
  });
});
