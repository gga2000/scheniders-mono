// The admin app is LTR (CLAUDE.md): the root document sets `<html lang>` and
// never `<html dir>`. LTR is the HTML default, so leaving `dir` off is what
// keeps it LTR.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { ProvidersStub, providerNonces } = vi.hoisted(() => {
  const providerNonces: (string | undefined)[] = [];
  return {
    providerNonces,
    ProvidersStub: ({ children, nonce }: { children?: ReactNode; nonce?: string }) => {
      providerNonces.push(nonce);
      return children;
    },
  };
});

interface LocalFontCall {
  src: string;
  adjustFontFallback?: false | string;
  declarations?: { prop: string; value: string }[];
}

const { fontCalls } = vi.hoisted(() => ({ fontCalls: [] as LocalFontCall[] }));

// Each next/font/local call becomes a face named after its file
// (`geist/latin`), plus `<name> Fallback` when it carries the size-adjusted
// fallback — the same shape `style.fontFamily` has in a real build.
vi.mock("next/font/local", () => ({
  default: (options: LocalFontCall) => {
    fontCalls.push(options);
    const name = options.src.replace(/^\.\//, "").replace(/\.woff2$/, "");
    return {
      style: {
        fontFamily: options.adjustFontFallback === false ? name : `${name}, ${name} Fallback`,
      },
    };
  },
}));
vi.mock("@/components/providers", () => ({ Providers: ProvidersStub }));
// The middleware's nonce for this response (lib/csp.ts).
const kept = vi.hoisted((): { lang?: string } => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-nonce": "bm9uY2U=" }),
  cookies: async () => ({ get: (name: string) => (name === "adminLang" && kept.lang ? { name, value: kept.lang } : undefined) }),
}));

import { useMerchantsLang } from "@/lib/console-lang";
import RootLayout, { metadata } from "./layout";

const appRoot = join(__dirname, "..");
const fontsDir = join(__dirname, "fonts");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name) ? [path] : [];
  });
}

/** The root layout reads the request's nonce, so it is async: render what it answers. */
async function rootMarkup(): Promise<string> {
  return renderToStaticMarkup(await RootLayout({ children: <main>admin</main> }));
}

describe("admin root document", () => {
  it("root layout sets <html lang> and no dir", async () => {
    const markup = await rootMarkup();
    const tag = markup.match(/<html\b[^>]*>/)?.[0];
    expect(tag).toBeDefined();
    expect(tag).toMatch(/\slang="en"/);
    expect(tag).not.toMatch(/\sdir=/);
  });

  // A person who picked English saw the Arabic menu for a moment on every load.
  it("draws the first answer in the kept language, and in Arabic on a first visit", async () => {
    const Said = () => <p>{`lang: ${useMerchantsLang()[0]}`}</p>;
    const drawn = async () => renderToStaticMarkup(await RootLayout({ children: <Said /> }));
    expect(await drawn()).toContain("lang: ar");
    kept.lang = "en";
    expect(await drawn()).toContain("lang: en");
    kept.lang = undefined;
  });

  it("sets no title, so the top bar's page name stays on the browser tab", () => {
    // A root title is applied after the page mounts and wrote "Fermi Admin"
    // over "Wallets · Fermi Admin" on every page but a shop's.
    expect(metadata.title).toBeUndefined();
  });

  it("gives its before-paint script the response's nonce, so the script policy lets it run", async () => {
    providerNonces.length = 0;
    const scripts = (await rootMarkup()).match(/<script\b[^>]*>/g);
    expect(scripts).toEqual(['<script nonce="bm9uY2U=">']);
    // and hands it to the providers for the theme's script (components/providers.test.tsx).
    expect(providerNonces).toEqual(["bm9uY2U="]);
  });

  it("defines the Geist variables as their subset faces, then one fallback", async () => {
    const body = (await rootMarkup()).match(/<body\b[^>]*>/)?.[0];
    expect(body).toContain(
      "--font-geist-sans:geist/latin, geist/latin-ext, geist/vietnamese, geist/cyrillic, geist/cyrillic-ext, geist/latin Fallback",
    );
    expect(body).toContain(
      "--font-geist-mono:geist-mono/latin, geist-mono/latin-ext, geist-mono/vietnamese, geist-mono/symbols2, geist-mono/cyrillic, geist-mono/cyrillic-ext, geist-mono/latin Fallback",
    );
  });

  it("gives every face a unicode-range and a committed file, and declares every committed file", () => {
    const declared = fontCalls.map((call) => {
      expect(call.declarations?.find((d) => d.prop === "unicode-range")?.value).toMatch(/^U\+/);
      expect(existsSync(join(fontsDir, call.src))).toBe(true);
      return call.src.replace(/^\.\//, "");
    });
    const committed = ["geist", "geist-mono"].flatMap((dir) =>
      readdirSync(join(fontsDir, dir))
        .filter((file) => file.endsWith(".woff2"))
        .map((file) => `${dir}/${file}`),
    );
    expect(declared.sort()).toEqual(committed.sort());
  });

  it("serves Geist Mono's box-drawing and block glyphs from its symbols2 subset", () => {
    // Google's Geist Mono has a symbols2 subset (U+23B8-23BD, U+2500-259F);
    // without it box-drawing text falls back to another monospace face.
    const symbols2 = fontCalls.find((call) => call.src === "./geist-mono/symbols2.woff2");
    expect(symbols2?.declarations).toEqual([
      { prop: "unicode-range", value: "U+2000-2001, U+2004-2008, U+200A, U+23B8-23BD, U+2500-259F" },
    ]);
  });

  it("no source file loads fonts from Google at build time", () => {
    // next/font/google downloads every face during `next build`; one failed
    // fetch fails the build. Geist is committed under app/fonts and loaded
    // with next/font/local instead.
    const offenders = sourceFiles(appRoot)
      .filter((file) => /["']next\/font\/google["']/.test(readFileSync(file, "utf8")))
      .map((file) => relative(appRoot, file));
    expect(offenders).toEqual([]);
  });
});
