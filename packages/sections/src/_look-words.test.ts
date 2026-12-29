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

/** Every quoted text of the look files, with its file. */
const strings = (ends: RegExp) => {
  const files = readdirSync(DIR, { recursive: true, encoding: "utf8" }).filter((f) => ends.test(f) && !f.includes(".test."));
  expect(files.length).toBeGreaterThan(20);
  return files.flatMap((f) => [...readFileSync(path.join(DIR, f), "utf8").matchAll(/"([^"\n]*)"/g)].map((m) => [f, m[1]!] as const));
};
const told = (found: (readonly [string, string])[]) => found.map(([f, s]) => `${f}: ${s}`);

describe("words in the shop's main colour", () => {
  it("take its readable version", () => {
    expect(told(strings(/\.tsx$/).filter(([, s]) => RAW.test(s) && WORDS.test(s)))).toEqual([]);
  });
});

describe("quiet words", () => {
  // Two joined letters overlap, and see-through ones show a dark spot there.
  it("are one solid colour, never see-through", () => {
    expect(told(strings(/\.tsx?$/).filter(([, s]) => /(?<![-\w])text-(bk-[a-z-]+|white|black)\/\d/.test(s)))).toEqual([]);
  });
});

describe("a product's facts", () => {
  // On a page read from the right, «128 GB» beside Arabic words turned round to «GB 128».
  it("stand on their own, so a Latin unit follows its number", () => {
    const files = readdirSync(DIR, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx") && !f.includes(".test."));
    const values = files.flatMap((f) => [...readFileSync(path.join(DIR, f), "utf8").matchAll(/(.{0,5})\{\w+\??\.value\b[^}]*\}/g)].map((m) => `${f}: ${m[0]}`));
    expect(values.length).toBeGreaterThan(3);
    expect(values.filter((v) => !v.includes(": <bdi>{"))).toEqual([]);
  });
});
