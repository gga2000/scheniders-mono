import { describe, expect, it } from "vitest";
import type { Category } from "../types";
import { liveCategoryHref } from "./category-href";

const categories = [{ slug: "toys" }, { slug: "ألعاب" }] as Category[];

describe("liveCategoryHref", () => {
  it.each([
    ["/categories/toys", "/categories/toys"],
    [`/categories/${encodeURIComponent("ألعاب")}`, `/categories/${encodeURIComponent("ألعاب")}`],
    ["/categories/gone", "/products"],
    ["/categories", "/categories"],
    ["/products/toys", "/products/toys"],
    ["https://example.com/categories/gone", "https://example.com/categories/gone"],
  ])("%s opens %s", (typed, opened) => expect(liveCategoryHref(typed, categories)).toBe(opened));
});
