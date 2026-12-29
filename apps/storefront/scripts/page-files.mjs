#!/usr/bin/env node
// =====================================================================
// What the store's pages send a phone to fetch
// =====================================================================
// Two kinds of waste that no page shows, read from the finished build.
//
// 1. A script that does not exist. A page asks ahead for the scripts of the
//    sections it draws, by the names in its react-loadable-manifest.json.
//    Next 16 writes a wrong name there when a section shares a module with
//    the page's own browser code and the layout does not have that module:
//    the phone asks for a file the build never made, then gets the right one.
//
// 2. zod, 31 KB gzipped. The server checks data with it and the editor's
//    preview needs it; a shopper's phone never does. One constant imported
//    from a file that also holds a schema is enough to bring all of it.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const build = join(dirname(fileURLToPath(import.meta.url)), "../.next");
const PAGES = "diagnostics/route-bundle-stats.json";
const ZOD_MARK = "$ZodType";
/** These draw a screen of their own and none of the shop's sections, so the
 *  names beside those sections are never used there. */
const OWN_SCREEN = new Set(["/s/[tenant]/my-order", "/s/[tenant]/l/[code]", "/s/[tenant]/b/[code]", "/s/[tenant]/g/[code]"]);

const stop = (why) => {
  console.error(`✗ ${why}`);
  process.exit(1);
};
const read = (file) => readFileSync(join(build, file), "utf8");
const readJson = (file) => JSON.parse(read(file));

// A missing build is a failure, not a pass.
if (!existsSync(join(build, PAGES))) stop(`No build at ${build}. Build the store first.`);

const manifests = readdirSync(join(build, "server/app"), { recursive: true }).filter((file) => file.endsWith("react-loadable-manifest.json"));
/** Who sends a page's phone for which file: the page itself, or a section by its module id. */
const asks = [
  ...readJson(PAGES).flatMap(({ route, firstLoadChunkPaths }) =>
    firstLoadChunkPaths.map((file) => ({ page: route, part: "the page itself", file: file.replace(/^\.next\//, "") })),
  ),
  ...manifests.flatMap((manifest) =>
    Object.values(readJson(join("server/app", manifest))).flatMap(({ id, files }) =>
      files.map((file) => ({ page: `/${dirname(dirname(manifest))}`, part: id, file })),
    ),
  ),
];
const scripts = [...new Set(asks.map((ask) => ask.file))].filter((file) => file.endsWith(".js") && existsSync(join(build, file)));
const zod = new Set(scripts.filter((file) => read(file).includes(ZOD_MARK)));

// The preview proves that both lists are still read right.
const isPreview = (page) => page.startsWith("/_preview/");
if (!asks.some((ask) => typeof ask.part === "number")) stop("No section is in the build's lists. Their shape changed: fix this script.");
if (!asks.some((ask) => isPreview(ask.page) && zod.has(ask.file))) stop(`The editor's preview shows no zod. Its mark "${ZOD_MARK}" changed: fix this script.`);

/** A section's name, for the message only. */
function nameOf(part) {
  if (typeof part !== "number") return part;
  for (const file of scripts) {
    const code = read(file);
    const target = code.match(new RegExp(`\\b${part},function\\(\\w\\)\\{\\w\\.n\\(\\w\\.i\\((\\d+)\\)\\)\\}`))?.[1];
    const name = target && code.slice(code.search(new RegExp(`\\b${target},\\w=>`))).match(/\.s\(\["(\w+)"/)?.[1];
    if (name) return name;
  }
  return `module ${part}`;
}

/** One line for each section, with the pages it does it on. */
function report(title, wrong, wayOut) {
  if (wrong.length === 0) return;
  console.error(`✗ ${title}`);
  for (const part of new Set(wrong.map((ask) => ask.part))) {
    const pages = [...new Set(wrong.filter((ask) => ask.part === part).map((ask) => ask.page))];
    console.error(`  ${nameOf(part)} on ${pages.length === 1 ? pages[0] : `${pages.length} pages: ${pages.slice(0, 3).join(", ")}${pages.length > 3 ? ", ..." : ""}`}`);
  }
  console.error(`  ${wayOut}\n`);
  process.exitCode = 1;
}

report(
  "These send every visitor for a script that does not exist:",
  asks.filter((ask) => !OWN_SCREEN.has(ask.page) && !existsSync(join(build, ask.file))),
  "The section and the page's own browser code import the same module, and the layout does not.\n  Give the section what it takes from there as a prop, from its server part (seen_lately.tsx does).",
);
report(
  "These bring zod to a shopper's phone:",
  asks.filter((ask) => zod.has(ask.file) && !isPreview(ask.page)),
  "Keep schemas in a file of their own, away from what the browser imports\n  (packages/shared/src/order-page-schemas.ts beside order-page.ts).",
);
if (!process.exitCode) console.log(`✓ ${new Set(asks.map((ask) => ask.page)).size} pages, ${scripts.length} scripts: none is asked for that does not exist, and no shopper gets zod`);
