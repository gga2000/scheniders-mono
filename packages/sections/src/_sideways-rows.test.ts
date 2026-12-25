// =====================================================================
// A sideways row starts in line with the page
// =====================================================================
// A row whose cards snap to their start brings the first card's edge to the
// row's own edge. When the row has side padding, the browser scrolls that
// padding away before anyone touches it, and the first card opens stuck to
// the edge of the phone while the rest of the page keeps its margin.
// `scroll-px-*`, the same as the padding, says where the page begins.
//
// A row that snaps to the middle of its cards has nothing to say: it cannot
// scroll back past its start.
// =====================================================================

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = path.dirname(fileURLToPath(import.meta.url));

/** A class list that makes a row slide sideways and gives it side padding on a phone. */
const paddedRows = (source: string) =>
  (source.match(/"[^"\n]*\bsnap-x\b[^"\n]*"/g) ?? []).filter((classes) => /(?:^"|\s)px-\S/.test(classes));

const sections = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
  .map((file) => ({ file, source: readFileSync(path.join(SRC, file), "utf8") }))
  .filter(({ source }) => source.includes("snap-start"))
  .flatMap(({ file, source }) => paddedRows(source).map((classes) => ({ file, classes })));

describe("a row that slides sideways", () => {
  it("is found in the sections", () => {
    expect(sections.length).toBeGreaterThanOrEqual(5);
  });

  it.each(sections)("$file opens on the page's margin", ({ classes }) => {
    const padding = /(?:^"|\s)px-(\S+?)(?="|\s)/.exec(classes)?.[1];
    expect(classes).toContain(`scroll-px-${padding}`);
  });
});
