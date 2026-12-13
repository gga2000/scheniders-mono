import { describe, expect, it } from "vitest";
import { changedRows, parsePageParts, parsePartValues, partsForCategory, partShows, storePageParts, tableHeadings, withBuiltIns } from "./product-page-parts";

const row = (over: Record<string, unknown>) => ({
  id: "p",
  kind: "text",
  name: "Care",
  body: null,
  category_ids: null,
  position: 0,
  removed_at: null,
  ...over,
});

describe("product page parts", () => {
  it("gives a shop with no list the four built-ins, for every product, in the old order", () => {
    expect(partsForCategory([], "bags").map((p) => p.kind)).toEqual(["description", "cards", "specs", "choices"]);
    expect(storePageParts([], null, {})).toEqual({ hidden: [], names: {}, custom: [] });
  });

  it("keeps the shop's order, drops bad rows and adds built-ins it has no row for at the end", () => {
    const parts = parsePageParts([
      row({ id: "b", kind: "specs", name: null, position: 1 }),
      row({ id: "a", kind: "list", position: 0 }),
      row({ id: "x", kind: "nonsense" }),
    ]);
    expect(withBuiltIns(parts).map((p) => p.kind)).toEqual(["list", "specs", "description", "cards", "choices"]);
  });

  it("shows a scoped part only in its categories, and a removed one nowhere", () => {
    const parts = parsePageParts([
      row({ id: "colours", kind: "list", category_ids: ["bags", "watches"], position: 0 }),
      row({ id: "notes", kind: "cards", name: "Notes", category_ids: ["perfume"], position: 1 }),
      row({ id: "old", kind: "text", removed_at: "2026-12-12T00:00:00Z", position: 2 }),
    ]);
    const ids = (cat: string | null) => partsForCategory(parts, cat).map((p) => p.id);
    expect(ids("bags")).toContain("colours");
    expect(ids("bags")).not.toContain("notes");
    expect(ids(null)).not.toContain("colours");
    expect(ids("perfume")).not.toContain("old");
  });

  it("tells the store page what to hide and fills the owner's parts that hold something", () => {
    const parts = parsePageParts([
      row({ id: "d", kind: "description", name: null, category_ids: ["perfume"], position: 0 }),
      row({ id: "c", kind: "cards", name: "Features", position: 1 }),
      row({ id: "t", kind: "text", name: "How to use", position: 2 }),
      row({ id: "l", kind: "list", name: "In the box", position: 3 }),
      row({ id: "tb", kind: "table", name: "Sizes", position: 4 }),
      row({ id: "f", kind: "fixed", name: "Warranty", body: " One year ", position: 5 }),
      row({ id: "e", kind: "text", name: "Empty", position: 6 }),
      row({ id: "s", kind: "specs", name: null, category_ids: [], position: 7 }),
    ]);
    const values = parsePartValues({
      t: "Spray twice",
      l: ["Bag", " ", "Strap"],
      tb: [["Size", "Width"], ["S", "20"], ["", " "]],
      e: "   ",
      junk: { nested: true },
    });
    expect(storePageParts(parts, "bags", values)).toEqual({
      hidden: ["description", "specs"],
      names: { cards: "Features" },
      custom: [
        { id: "t", kind: "text", name: "How to use", text: "Spray twice", at: "end" },
        { id: "l", kind: "list", name: "In the box", items: ["Bag", "Strap"], at: "end" },
        { id: "tb", kind: "table", name: "Sizes", rows: [["Size", "Width"], ["S", "20"]], at: "end" },
        { id: "f", kind: "fixed", name: "Warranty", text: "One year", at: "end" },
      ],
    });
  });

  it("does not show a table that has only its headings", () => {
    const parts = parsePageParts([row({ id: "tb", kind: "table", name: "Sizes" })]);
    expect(storePageParts(parts, null, { tb: [["Size", "Width"]] }).custom).toEqual([]);
  });

  it("places each of the owner's parts under the built-in above it in the list", () => {
    const parts = parsePageParts([
      row({ id: "a", kind: "fixed", name: "Warranty", body: "1 year", position: 0 }),
      row({ id: "d", kind: "description", name: "About it", position: 1 }),
      row({ id: "b", kind: "fixed", name: "Care", body: "Dry clean", position: 2 }),
      row({ id: "c", kind: "cards", name: null, position: 3 }),
      row({ id: "e", kind: "fixed", name: "Returns", body: "7 days", position: 4 }),
    ]);
    const page = storePageParts(parts, null, {});
    expect(page.custom.map((p) => [p.id, p.at])).toEqual([["a", "top"], ["b", "description"], ["e", "end"]]);
    expect(page.names).toEqual({ description: "About it" });
  });

  it("keeps a part on every product but the categories it was taken off, new categories included", () => {
    const part = parsePageParts([row({ id: "w", kind: "fixed", hidden_category_ids: ["bags"] })])[0];
    expect(partShows(part, "bags")).toBe(false);
    expect(partShows(part, "a-category-made-later")).toBe(true);
    expect(partShows(part, null)).toBe(true);
  });

  it("reads a table part's headings from its text, Arabic or Latin commas", () => {
    expect(tableHeadings("المقاس، الصدر, الطول ,")).toEqual(["المقاس", "الصدر", "الطول"]);
    expect(tableHeadings(null)).toEqual([]);
  });

  it("writes only the rows a change touched, matching a built-in by kind when it had no row yet", () => {
    const fresh = withBuiltIns(parsePageParts([row({ id: "w", kind: "fixed", name: "Warranty", body: "1 year", position: 0 })]));
    const renamed = fresh.map((p) => (p.kind === "cards" ? { ...p, name: "Features" } : p));
    expect(changedRows(fresh, renamed).map((p) => [p.kind, p.name])).toEqual([["cards", "Features"]]);
    const moved = [fresh[1], fresh[0], ...fresh.slice(2)];
    expect(changedRows(fresh, moved).map((p) => [p.id, p.position])).toEqual([["builtin:description", 0], ["w", 1]]);
    expect(changedRows(fresh, fresh)).toEqual([]);
  });
});
