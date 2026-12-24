#!/usr/bin/env node
// Page size budget for the merchant app and the staff console.
//
// Run from an app folder after its build. Adds up the JavaScript each listed
// page downloads on a first visit (gzipped, what crosses the network) and
// fails when a page passes its limit in that app's `page-size-budget.json`.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const appDir = process.cwd();
const statsPath = join(appDir, ".next/diagnostics/route-bundle-stats.json");

// A missing build is a failure, not a pass.
if (!existsSync(statsPath)) {
  console.error(`✗ No page sizes at ${statsPath}. Build this app first.`);
  process.exit(1);
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const { first_load_gzip_kb: budgets } = readJson(join(appDir, "page-size-budget.json"));
const pages = new Map(readJson(statsPath).map((page) => [page.route, page.firstLoadChunkPaths]));
// Polyfills only reach browsers that need them.
const polyfills = new Set((readJson(join(appDir, ".next/build-manifest.json")).polyfillFiles ?? []).map((file) => `.next/${file}`));

const sizes = new Map();
const gzipSize = (file) => {
  if (!sizes.has(file)) sizes.set(file, gzipSync(readFileSync(join(appDir, file)), { level: 9 }).length);
  return sizes.get(file);
};

let failed = false;
for (const [route, limit] of Object.entries(budgets)) {
  const files = pages.get(route)?.filter((file) => file.endsWith(".js") && !polyfills.has(file));
  if (!files?.length) {
    console.error(`✗ ${route}: not in this build. Was the page renamed? Update page-size-budget.json.`);
    failed = true;
    continue;
  }
  const kb = Math.round(files.reduce((sum, file) => sum + gzipSize(file), 0) / 1024);
  const over = kb > limit;
  failed ||= over;
  console[over ? "error" : "log"](`${over ? "✗" : "✓"} ${route}: ${kb} KB (limit ${limit} KB)`);
}

if (failed) {
  console.error("\nA page got heavier than its limit. Load the new part on first use (LazyPart in\napps/platform/components/layout), or raise the limit in the same commit and say why.");
  process.exit(1);
}
