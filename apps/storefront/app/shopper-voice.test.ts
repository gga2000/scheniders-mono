// The storefront's own pages (404, error, a paused store) and the checkout's
// server messages talk to the shopper in the short Iraqi voice the section
// chrome uses: «ما كدرنا… جرّب مرة ثانية», «مو موجودة», «هسه». The formal
// wording they replaced («حاول مرة أخرى», «يرجى», «تعذّر», «غير متاح»)
// must not creep back in.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const appRoot = join(__dirname, "..");

const FILES = [
  "app/error.tsx",
  "app/global-error.tsx",
  "app/not-found.tsx",
  "app/s/[tenant]/not-found.tsx",
  "app/s/[tenant]/layout.tsx",
  "app/actions/checkout.ts",
  "app/api/checkout/orders/route.ts",
  "lib/tenant-order-gate.ts",
] as const;

const FORMAL: { pattern: RegExp; say: string }[] = [
  { pattern: /حاول|المحاولة/, say: "جرّب" },
  { pattern: /مرة أخرى/, say: "مرة ثانية" },
  { pattern: /يرجى|الرجاء|عذراً/, say: "the plain ask" },
  { pattern: /تعذّر|تعذر/, say: "ما كدرنا" },
  { pattern: /جارٍ|جاري/, say: "دا …" },
  { pattern: /غير (?:موجود|متاح|صالح|صحيح|نشط|متوفر)/, say: "مو … / ما بقى" },
  { pattern: /حدث خطأ|فشل/, say: "صار خطأ / ما كدرنا" },
  { pattern: /قدرنا/, say: "كدرنا, spelt with ك" },
  { pattern: /حالياً|لاحقاً|مؤقتاً/, say: "هسه / بعدين / شوية" },
];

/** The Arabic string literals of a source file, comments left out. */
function arabicLiterals(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
  const literals = code.match(/"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|>[^<>{}]*</g) ?? [];
  return literals.filter((text) => /[ء-ي]/.test(text));
}

describe("the storefront's own pages speak the shopper's voice", () => {
  for (const file of FILES) {
    it(`${file} has no formal wording left`, () => {
      const literals = arabicLiterals(readFileSync(join(appRoot, file), "utf8"));
      expect(literals.length, `${file} shows the shopper no Arabic?`).toBeGreaterThan(0);
      for (const text of literals) {
        for (const { pattern, say } of FORMAL) {
          expect(pattern.test(text), `${file}: ${text.trim()} — say ${say}`).toBe(false);
        }
      }
    });
  }
});
