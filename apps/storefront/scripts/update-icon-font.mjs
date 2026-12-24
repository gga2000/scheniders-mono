// Refreshes the self-hosted icon font after a change to ICON_NAMES
// (packages/sections/src/helpers/icon-names.ts). Run from apps/storefront:
//   node --experimental-strip-types scripts/update-icon-font.mjs
// It downloads the subset Google Fonts serves for the list, saves it under a
// name that holds its own hash (the file is cached for good), and rewrites
// lib/icon-font-file.json, which the layout and icon-font.test.ts read.
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { ICON_FONT_SUBSET_HREF, ICON_NAMES } from "../../../packages/sections/src/helpers/icon-names.ts";

// Google picks the file format from the user agent; a current Chrome gets woff2.
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";

async function get(url) {
  const response = await fetch(url, { headers: { "user-agent": USER_AGENT } });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response;
}

const css = await (await get(ICON_FONT_SUBSET_HREF)).text();
const fontUrls = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\) format\('woff2'\)/g)].map((m) => m[1]);
if (fontUrls.length !== 1) throw new Error(`expected one woff2 file, got ${fontUrls.length}`);
const font = Buffer.from(await (await get(fontUrls[0])).arrayBuffer());

const dir = new URL("../public/icon-font/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const old of readdirSync(dir)) if (old.endsWith(".woff2")) rmSync(new URL(old, dir));
const file = `material-symbols.${createHash("sha256").update(font).digest("hex").slice(0, 12)}.woff2`;
writeFileSync(new URL(file, dir), font);
writeFileSync(
  new URL("../lib/icon-font-file.json", import.meta.url),
  `${JSON.stringify({ file, names: ICON_NAMES }, null, 2)}\n`,
);
console.log(`${file}: ${font.length} bytes, ${ICON_NAMES.length} icons`);
