// The two WhatsApp marks: the outline one (ring + handset, no filled disc) for
// a light glyph on a dark surface, the express dock's WhatsApp segment, and
// the filled one of every other button.

import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { WhatsAppButton, WhatsAppIcon, WhatsAppOutlineIcon } from "./helpers/primitives";

describe("WhatsAppOutlineIcon", () => {
  const html = renderToStaticMarkup(<WhatsAppOutlineIcon className="h-5 w-5" />);

  it("is a decorative currentColor glyph with no colour of its own", () => {
    expect(html).toMatch(/^<svg viewBox="0 0 24 24"/);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('fill="currentColor"');
    expect(html).toContain('class="h-5 w-5"');
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgba?\(|drop-shadow/);
  });

  it("draws the outline mark, not the filled one", () => {
    expect(html).toContain('d="M17.472 14.382');
    const filled = renderToStaticMarkup(<WhatsAppIcon />);
    expect(filled).toContain('d="M12.031 6.172');
    expect(filled).not.toBe(html);
  });
});

describe("WhatsAppIcon", () => {
  it("casts the first design's hard shadow only where it is asked to: under a dark icon it fills in the handset", () => {
    expect(renderToStaticMarkup(<WhatsAppIcon className="h-5 w-5" />)).toContain('class="h-5 w-5"');
    expect(renderToStaticMarkup(<WhatsAppIcon shadow className="h-5 w-5" />)).toContain("drop-shadow-[1px_1px_0px_#1a1a1a]");
  });
});

describe("WhatsAppButton", () => {
  it("writes on the green in the ink that reads on it, and on the surface in the shop's own", () => {
    expect(renderToStaticMarkup(<WhatsAppButton href="#" tone="solid">x</WhatsAppButton>)).toContain("color:var(--bk-ink-on-success");
    expect(renderToStaticMarkup(<WhatsAppButton href="#">x</WhatsAppButton>)).toContain("color:var(--bk-ink,");
  });
});
