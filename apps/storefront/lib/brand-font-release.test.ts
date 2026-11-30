// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BRAND_FONT_RELEASE_DEADLINE_MS,
  brandFontNoScriptCss,
  brandFontReleaseScript,
  releaseBrandFonts,
} from "./brand-font-release";

const VARS = { "--font-cairo": "'a', 'b Fallback'", "--font-dm-sans": "'c'" };

/** Adds a page script, and (when `loaded`) the resource entry the browser makes once it has downloaded. */
function addScript(src: string, opts: { loaded: boolean; nomodule?: boolean }, entries: { name: string }[]): void {
  const el = document.createElement("script");
  el.src = src;
  if (opts.nomodule) el.setAttribute("nomodule", "");
  document.head.appendChild(el);
  if (opts.loaded) entries.push({ name: el.src });
}

let entries: { name: string }[];

beforeEach(() => {
  vi.useFakeTimers();
  entries = [];
  vi.spyOn(performance, "getEntriesByType").mockImplementation(
    () => entries as unknown as PerformanceEntryList,
  );
  document.head.innerHTML = "";
  document.documentElement.removeAttribute("style");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const full = () => document.documentElement.style.getPropertyValue("--font-cairo");

describe("releaseBrandFonts", () => {
  it("holds the fonts while a page script is still downloading, then releases them", () => {
    addScript("/_next/static/chunks/a.js", { loaded: true }, entries);
    addScript("/_next/static/chunks/b.js", { loaded: false }, entries);
    releaseBrandFonts(VARS, BRAND_FONT_RELEASE_DEADLINE_MS);
    vi.advanceTimersByTime(1000);
    expect(full()).toBe("");

    entries.push({ name: new URL("/_next/static/chunks/b.js", document.baseURI).href });
    vi.advanceTimersByTime(200);
    expect(full()).toBe("'a', 'b Fallback'");
    expect(document.documentElement.style.getPropertyValue("--font-dm-sans")).toBe("'c'");
  });

  it("does not wait for the nomodule polyfills, which a current browser never fetches", () => {
    addScript("/_next/static/chunks/a.js", { loaded: true }, entries);
    addScript("/_next/static/chunks/polyfills.js", { loaded: false, nomodule: true }, entries);
    releaseBrandFonts(VARS, BRAND_FONT_RELEASE_DEADLINE_MS);
    expect(full()).toBe("'a', 'b Fallback'");
  });

  it("ignores scripts from other origins (ad pixels)", () => {
    addScript("/_next/static/chunks/a.js", { loaded: true }, entries);
    addScript("https://connect.facebook.net/fbevents.js", { loaded: false }, entries);
    releaseBrandFonts(VARS, BRAND_FONT_RELEASE_DEADLINE_MS);
    expect(full()).toBe("'a', 'b Fallback'");
  });

  it("starts the fonts at the deadline even if a script never arrives", () => {
    addScript("/_next/static/chunks/stuck.js", { loaded: false }, entries);
    releaseBrandFonts(VARS, 3000);
    vi.advanceTimersByTime(2900);
    expect(full()).toBe("");
    vi.advanceTimersByTime(300);
    expect(full()).toBe("'a', 'b Fallback'");
  });

  it("waits for the document to be parsed, when every script tag is in the page", () => {
    const state = vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    releaseBrandFonts(VARS, BRAND_FONT_RELEASE_DEADLINE_MS);
    vi.advanceTimersByTime(500);
    expect(full()).toBe("");
    state.mockReturnValue("interactive");
    vi.advanceTimersByTime(200);
    expect(full()).toBe("'a', 'b Fallback'");
  });
});

describe("brandFontReleaseScript", () => {
  it("is self-contained: it runs with nothing but its own body and the document", () => {
    addScript("/_next/static/chunks/a.js", { loaded: true }, entries);
    const script = brandFontReleaseScript(VARS);
    // A function built from the source text sees none of this module's scope.
    new Function(script)();
    expect(full()).toBe("'a', 'b Fallback'");
  });

  it("cannot be closed early by a value", () => {
    const script = brandFontReleaseScript({ "--x": "</script><b>" });
    expect(script).not.toContain("</script>");
  });
});

describe("brandFontNoScriptCss", () => {
  it("declares every stack !important so it wins over the inline fallback", () => {
    expect(brandFontNoScriptCss(VARS)).toBe(
      "html{--font-cairo:'a', 'b Fallback' !important;--font-dm-sans:'c' !important}",
    );
  });
});
