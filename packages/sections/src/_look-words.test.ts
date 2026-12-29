// A shop wears any main colour it likes, so a look never sets words in the raw
// colour: a yellow one is unreadable on cream, a black one on a dark footer.
// `text-bk-primary-text`, `-display` and `-on-ink` are the same colour, kept
// readable; the raw one is for drawings.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const DIR = path.resolve(__dirname, "looks/t2");
const RAW = /(?<![-\w:])text-bk-primary(?![-\w])/;
const WORDS = /(?<![-\w:])(font-bk-|text-\[\d|leading-)/;

describe("words in the shop's main colour", () => {
  it("take its readable version", () => {
    const files = readdirSync(DIR, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));
    expect(files.length).toBeGreaterThan(20);
    const raw = files.flatMap((f) =>
      [...readFileSync(path.join(DIR, f), "utf8").matchAll(/"([^"\n]*)"/g)].map((m) => m[1]!).filter((s) => RAW.test(s) && WORDS.test(s)).map((s) => `${f}: ${s}`),
    );
    expect(raw).toEqual([]);
  });
});
