// What these looks do not draw themselves: a part a shop adds from the
// library, and the product page of a shop that kept its old one. They were
// drawn for dark words on a pale page; three of these pages are blue, red and
// green under white words.

import { describe, expect, it } from "vitest";
import { keptPage } from "../t4/shell/kept-page.styles";
import { readyParts } from "../t4/shell/ready-parts.styles";
import { skinOf } from "./skin";

const css = skinOf("cover_spin", "0", 800);
const hintRules = [...css.matchAll(/([^{}]+)::placeholder\s*\{/g)].map(([, selector]) => selector ?? "");

describe("parts these looks do not draw", () => {
  it("read on a strong colour", () => {
    expect(css).toContain(readyParts("[data-store-root]"));
    expect(css).toContain(keptPage("[data-store-root]"));
  });

  // The order form's label rests inside its field, and the field hides its
  // example until the label has moved up. A look that colours every example
  // draws the example number over the label.
  it("leave the example to a field that says its own colour for it", () => {
    expect(hintRules.length).toBeGreaterThan(0);
    for (const selector of hintRules) expect(selector).toContain(':not([class*="placeholder:"])');
  });
});
