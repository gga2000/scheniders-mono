import { describe, expect, it } from "vitest";
import { fallbackFontStack, subsetFontStack } from "./font-stack";

const face = (fontFamily: string) => ({ style: { fontFamily } });

describe("subsetFontStack", () => {
  it("keeps the faces in priority order and moves the size-adjusted fallback after all of them", () => {
    // The Latin face carries the fallback. Left in place it would sit between
    // the Latin and Arabic faces, and a local Arial (which has Arabic glyphs)
    // would render Arabic text before the Arabic face is ever tried.
    expect(
      subsetFontStack([
        face("'cairoLatin', 'cairoLatin Fallback'"),
        face("'cairoLatinExt'"),
        face("'cairoArabic'"),
      ]),
    ).toBe("'cairoLatin', 'cairoLatinExt', 'cairoArabic', 'cairoLatin Fallback'");
  });

  it("accepts the unquoted, unspaced form and lists a repeated fallback once", () => {
    expect(
      subsetFontStack([face("a,a Fallback"), face("b,a Fallback"), face("c")]),
    ).toBe("a, b, c, a Fallback");
  });

  it("is a no-op for a single face", () => {
    expect(subsetFontStack([face("'geist', 'geist Fallback'")])).toBe(
      "'geist', 'geist Fallback'",
    );
  });

  it("rejects an empty list instead of producing an empty font-family", () => {
    expect(() => subsetFontStack([])).toThrow();
  });
});

describe("fallbackFontStack", () => {
  it("keeps only the size-adjusted fallbacks, each once", () => {
    expect(
      fallbackFontStack([
        face("'cairoLatin', 'cairoLatin Fallback'"),
        face("'cairoLatinExt'"),
        face("'cairoArabic'"),
      ]),
    ).toBe("'cairoLatin Fallback'");
    expect(fallbackFontStack([face("a,a Fallback"), face("b,a Fallback"), face("c")])).toBe("a Fallback");
  });

  it("names no face, so nothing is downloaded", () => {
    const faces = [face("'plexLatin', 'plexLatin Fallback'"), face("'plexArabic'")];
    const only = fallbackFontStack(faces);
    expect(only).not.toContain("'plexArabic'");
    expect(subsetFontStack(faces)).toContain("'plexArabic'");
  });

  it("falls back to sans-serif rather than an empty font-family", () => {
    expect(fallbackFontStack([face("'a'"), face("'b'")])).toBe("sans-serif");
  });

  it("rejects an empty list", () => {
    expect(() => fallbackFontStack([])).toThrow();
  });
});
