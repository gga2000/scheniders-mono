import { describe, expect, it } from "vitest";
import { EMPTY_BRAND_KIT, hexContrast } from "@scheniders/shared";
import { shopColours } from "./shop-colours";

const contrast = (a: string, b: string): number => hexContrast(a, b) ?? 0;

describe("shopColours", () => {
  it.each(["#ffffff", "#000000", "#efff00", "#ffd29a", "#d6172f", "#1c7a6c", "#1a2a6c", "#8a8a8a", "#ff5a8a", "#00ffff"])("keeps every word readable in a shop whose colour is %s", (colour) => {
    const { own, on, tint, soft, ink, dark } = shopColours(colour);
    expect(own).toBe(colour);
    expect(contrast(on, own)).toBeGreaterThanOrEqual(3);
    expect(contrast(ink, tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ink, soft)).toBeGreaterThanOrEqual(3);
    expect(contrast(tint, dark)).toBeGreaterThanOrEqual(4.5);
  });

  it("uses Fermi's own colour for a shop that has none, or one that can't be read", () => {
    const fermi = shopColours(EMPTY_BRAND_KIT.colors.primary);
    for (const colour of [null, undefined, "", "red", "#12"]) expect(shopColours(colour)).toEqual(fermi);
  });

  it("reads a colour with spaces around it", () => {
    expect(shopColours(" #1c7a6c ")).toEqual(shopColours("#1c7a6c"));
  });
});
