import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..");
const source = readFileSync(join(root, "app/fonts/brand-fonts.ts"), "utf8");
const trimScript = readFileSync(join(root, "scripts/trim-brand-fonts.py"), "utf8");

/** Every code point in a CSS unicode-range value. */
function codePoints(range: string): Set<number> {
  const points = new Set<number>();
  for (const part of range.split(",")) {
    const [from = "", to = from] = part.trim().replace("U+", "").split("-");
    for (let point = parseInt(from, 16); point <= parseInt(to, 16); point += 1) points.add(point);
  }
  return points;
}

function declaredRange(face: string): Set<number> {
  const call = source.split(`const ${face} = localFont(`)[1]?.split("});")[0] ?? "";
  return codePoints(/value: "([^"]+)"/.exec(call)?.[1] ?? "");
}

const scriptCore = codePoints(
  [...(/\nCORE = \(([\s\S]*?)\n\)/.exec(trimScript)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((line) => line[1]).join(""),
);

describe("Arabic brand font files", () => {
  it.each(["notoSansArabicArabic", "plexArabicArabic"])("%s: the core file holds what its face declares", (face) => {
    expect(scriptCore.size).toBeGreaterThan(100);
    expect(declaredRange(`${face}Core`)).toEqual(scriptCore);
  });

  it.each(["notoSansArabicArabic", "plexArabicArabic"])("%s: core and full faces cover the whole subset once", (face) => {
    const core = declaredRange(`${face}Core`);
    const rest = declaredRange(face);
    // Cairo keeps Google's undivided Arabic range.
    expect(new Set([...core, ...rest])).toEqual(declaredRange("cairoArabic"));
    expect([...core].filter((point) => rest.has(point))).toEqual([]);
  });

  it("needs only the core file for everyday Arabic, Kurdish and Persian text", () => {
    const text = "العطر الأصلي، ٢٥٬٠٠٠ دينار؟ ئێمە کوردین ڕۆژ ڵ ڤ گ چ پ ژ ی هٔ مُحَمَّد۱۲۳";
    const missing = [...text].filter((letter) => letter !== " " && !scriptCore.has(letter.codePointAt(0) ?? 0));
    expect(missing).toEqual([]);
  });
});
