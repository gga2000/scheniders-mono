// The product page is where ad visitors land, so its first paint is the
// store's first impression on a weak phone signal.
//
// A loading.tsx in this route wraps the page in a Suspense boundary. The
// server then sends the skeleton first and the real page inside a hidden
// block, which the browser can reveal only once the LAST byte of the page has
// arrived and been parsed (React then holds the reveal up to 300 ms more to
// batch it). Measured on a throttled mid-range phone (slow 4G, 4x CPU, 7
// runs, 29 Nov 2026): photo and title on screen at 1.74 s with the skeleton,
// 1.26 s without. Moves between pages keep their tap feedback through
// StoreLink's pending bar (@scheniders/sections helpers/store-context).
import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";

describe("product page first paint", () => {
  it("has no route skeleton holding the page back", () => {
    expect(existsSync(join(import.meta.dirname, "loading.tsx"))).toBe(false);
  });
});
