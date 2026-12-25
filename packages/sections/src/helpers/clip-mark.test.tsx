import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Product } from "../types";
import { CardClip, ClipMark, ClipStage } from "./clip-mark";
import { shareInView } from "./clip-player";

const clip = { url: "https://x.example/c.mp4", seconds: 6.2, sound: true };

describe("ClipMark", () => {
  it("adds nothing to a product without a clip", () => {
    expect(renderToStaticMarkup(<ClipMark product={{}} />)).toBe("");
    expect(renderToStaticMarkup(<ClipStage product={{}} locale="ar" />)).toBe("");
  });

  it("marks the photo and asks the phone for no video by itself", () => {
    const html = renderToStaticMarkup(<ClipMark product={{ clip }} />);
    expect(html).toContain(`data-clip="${clip.url}"`);
    expect(html).toContain("0:06");
    expect(html).not.toContain("<video");
    expect(html).not.toContain("preload");
  });

  it("keeps to the side a card leaves free, in either reading direction", () => {
    const product: Product = { id: "p1", name: "Product", price: 20_000, stock_quantity: 5, clip };
    const draw = (props: Omit<Parameters<typeof CardClip>[0], "product">) => renderToStaticMarkup(<CardClip product={product} {...props} />);
    expect(draw({ locale: "ar" })).toContain("left-2 top-2");
    expect(draw({ locale: "en" })).toContain("right-2 top-2");
    expect(draw({ locale: "ku", side: "start" })).toContain("right-2 top-2");
    expect(draw({ locale: "en", side: "start" })).toContain("left-2 top-2");
  });

  it("offers sound on the product page only when the clip has it", () => {
    expect(renderToStaticMarkup(<ClipStage product={{ clip }} locale="ar" />)).toContain('data-sound="off"');
    expect(renderToStaticMarkup(<ClipStage product={{ clip: { ...clip, sound: false } }} locale="ar" />)).not.toContain('data-sound="off"');
  });
});

describe("shareInView", () => {
  const box = (top: number, left = 0) => ({ top, left, width: 100, height: 100, bottom: top + 100, right: left + 100 });

  it("says how much of a photo is on the screen", () => {
    expect(shareInView(box(0), 400, 800)).toBe(1);
    expect(shareInView(box(750), 400, 800)).toBe(0.5);
    // A row that scrolls sideways.
    expect(shareInView(box(0, 375), 400, 800)).toBe(0.25);
    expect(shareInView(box(900), 400, 800)).toBe(0);
    expect(shareInView({ ...box(0), width: 0, height: 0 }, 400, 800)).toBe(0);
  });
});
