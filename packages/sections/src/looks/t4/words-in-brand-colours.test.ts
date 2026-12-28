// A shop wears any colours: a ready theme, a random set, its own. One of them
// written straight on another may not read, so in these looks words only take
// the colours the kit has measured (`--bk-words-on-…`, `--bk-…-on-…`, `-text`,
// `-display`). A drawn shape may be the plain colour, and so may words on that
// same colour's own words: a measured pair reads either way round.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** Paper doilies: the element's colour is the paper's, its words have their own. */
const SHAPES = [".t4s-st-doily", ".t4ds li:nth-child(even)", ".t4ds li:nth-child(3n)"];

const files = readdirSync(HERE, { recursive: true, encoding: "utf8" }).filter((file) => /(?:^|[./\\])styles\.ts$/.test(file));

const rawWords = (css: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body = ""]) => {
      const raw = /(?:^|;)color:var\(--bk-(primary|secondary|accent)\)/.exec(body)?.[1];
      return raw !== undefined && !body.includes(`background:var(--bk-words-on-${raw})`);
    })
    .map(([, selector]) => (selector ?? "").trim());

describe("words in the shop's own colours", () => {
  it("reads every style file of these looks", () => {
    expect(files.length).toBeGreaterThan(25);
  });

  it("sees a raw brand colour on words, and not one on a ground or a line", () => {
    expect(rawWords(".a{color:var(--bk-primary)}.b{background:var(--bk-primary);color:var(--bk-on-primary)}.c{border-color:var(--bk-accent)}")).toEqual([".a"]);
  });

  it("lets a measured pair be turned around, and no other", () => {
    expect(rawWords(".a{background:var(--bk-words-on-accent);color:var(--bk-accent)}.b{background:var(--bk-words-on-accent);color:var(--bk-primary)}")).toEqual([".b"]);
  });

  it.each(files)("%s writes in measured colours only", (file) => {
    const css = readFileSync(path.join(HERE, file), "utf8").replaceAll(/\$\{[^{}]*\}/g, "");
    expect(rawWords(css).filter((selector) => !SHAPES.includes(selector))).toEqual([]);
  });
});
