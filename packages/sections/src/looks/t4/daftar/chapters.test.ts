import { describe, expect, it } from "vitest";
import type { Product } from "../../../types";
import { chaptersOf } from "./chapters";

const group = (name: string, count: number) => ({
  name,
  products: Array.from({ length: count }, (_, i) => ({ id: `${name}-${i}` }) as Product),
});
const shape = (chapters: { name: string; products: Product[] }[]) => chapters.map((c) => [c.name, c.products.length]);

describe("chapters", () => {
  it("keeps every line of a small shop", () => {
    expect(shape(chaptersOf([group("books", 4), group("pens", 3)], { perChapter: 6, lines: 16 }))).toEqual([
      ["books", 4],
      ["pens", 3],
    ]);
  });
  it("stops where the page ends, never on a chapter with no lines", () => {
    const chapters = chaptersOf([group("a", 9), group("b", 9), group("c", 9)], { perChapter: 6, lines: 15 });
    expect(shape(chapters)).toEqual([
      ["a", 6],
      ["b", 6],
    ]);
  });
});
