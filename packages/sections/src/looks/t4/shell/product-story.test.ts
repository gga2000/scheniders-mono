import { describe, expect, it } from "vitest";
import type { Product } from "../../../types";
import { productStory, storyParagraphs } from "./product-story";

const product = (over: Partial<Product>) => ({ id: "p1", name: "كرسي", price: 1000, ...over }) as Product;

describe("storyParagraphs", () => {
  it("reads one paragraph per line and drops leftover tags", () => {
    expect(storyParagraphs("<p>سطر أول</p><p>سطر&nbsp;ثاني</p>\n\n ثالث ")).toEqual(["سطر أول", "سطر ثاني", "ثالث"]);
  });
  it("is empty for a product without a description", () => {
    expect(storyParagraphs(null)).toEqual([]);
  });
});

describe("productStory", () => {
  it("sets a short opening large and keeps the rest as text", () => {
    const story = productStory(product({ description: "كرسي واحد يغيّر الزاوية.\nقماش خشن." }), "ar");
    expect(story?.lead).toBe("كرسي واحد يغيّر الزاوية.");
    expect(story?.paragraphs).toEqual(["قماش خشن."]);
  });
  it("never sets a long paragraph large", () => {
    const long = "كلمة ".repeat(60).trim();
    const story = productStory(product({ description: long }), "ar");
    expect(story?.lead).toBe("");
    expect(story?.paragraphs).toEqual([long]);
  });
  it("says the size only when the shop gave one", () => {
    const sized = productStory(product({ dimensions: { width_cm: 82, depth_cm: null, height_cm: 74 } }), "ar");
    expect(sized?.facts).toEqual([{ name: "القياس", value: "82 × 74 سم" }]);
    expect(productStory(product({ description: "نص" }), "ar")?.facts).toEqual([]);
  });
  it("is nothing for a product the shop wrote nothing about", () => {
    expect(productStory(product({}), "ar")).toBeNull();
  });
});
