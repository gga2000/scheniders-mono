import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readTexts, writeTexts } from "./lib/page-texts/sort";
import { PHONE_SEGMENT, phoneRewrites } from "./lib/phone-route";

// pnpm keeps the real package under the workspace root's .pnpm store.
const SPARTICUZ_CHROMIUM_BIN = "../../node_modules/.pnpm/@sparticuz+chromium@*/node_modules/@sparticuz/chromium/bin/**";

// Sent on every response. frame-ancestors 'self' stops other sites from
// loading the merchant admin in a hidden frame (clickjacking); the admin's own
// label and payslip previews are same-origin and keep working.
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Scanner (camera) and voice notes (microphone) run on our own pages only.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()" },
];

// The build cache reuses a loader's earlier results until its name or options
// change, and does not look at its code. With a print of the code among the
// options, an edited loader runs again.
const SECTION_LOADER = "./build-loaders/section-settings-only.mjs";
const SECTION_LOADER_PRINT = createHash("sha256").update(readFileSync(join(process.cwd(), SECTION_LOADER))).digest("hex");

const nextConfig: NextConfig = {
  // StrictMode helps catch bugs in development
  reactStrictMode: true,
  poweredByHeader: false,

  // Transpile workspace packages
  transpilePackages: ["@scheniders/sections", "@scheniders/shared", "@scheniders/supabase", "@scheniders/ui"],

  // The browser gets the sections' settings without their drawing code, which
  // only the store runs (see the loader).
  turbopack: {
    rules: {
      "**/packages/sections/src/**/*.tsx": {
        condition: "browser",
        loaders: [{ loader: SECTION_LOADER, options: { print: SECTION_LOADER_PRINT } }],
      },
    },
  },

  // Externalize pdf-parse and pdfjs-dist from the server bundle
  // so Node.js resolves them natively (avoids Turbopack worker issues)
  serverExternalPackages: ["pdf-parse", "pdfjs-dist", "puppeteer-core", "@sparticuz/chromium"],

  // @sparticuz/chromium reads its compressed browser from bin/ with fs at
  // runtime, so the file tracer never sees it. Ship it with the PDF routes.
  outputFileTracingIncludes: {
    "/api/generate-batch-pdf": [SPARTICUZ_CHROMIUM_BIN],
    "/api/payslip-pdf": [SPARTICUZ_CHROMIUM_BIN],
  },

  // Image hosts — Supabase Storage serves through a CDN, but we still
  // want Next's optimizer for avif/webp + responsive sizes. The
  // remotePatterns wildcard covers both the active project and any
  // legacy/archived buckets still referenced in DB rows.
  images: {
    remotePatterns: [
      {
        protocol: "https",
        // This project's own storage only, as in packages/ui/src/thumb-img.tsx.
        hostname: "sduvpgqwhxragxtxztur.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
    // An uploaded picture never changes under its address (every upload gets a new
    // name), so a resized copy stays good for a month instead of being made again
    // every four hours.
    minimumCacheTTL: 60 * 60 * 24 * 31,
    formats: ["image/avif", "image/webp"],
    deviceSizes: [320, 390, 640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },


  typescript: {
    ignoreBuildErrors: true,
  },

  // Bundle optimization - tree-shake these large packages
  experimental: {
    // Off on purpose. A build that starts from an earlier build's cache first gives the
    // CSS step the old globals.css, and the step keeps it: it compares file times, not
    // contents. The new pages then go live with old styles, as the top search did on
    // 25 Dec 2026. Turn it on again once https://github.com/vercel/next.js/issues/100326
    // is closed. The time saved in compiling was lost in storing the cache.
    turbopackFileSystemCacheForBuild: false,
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "framer-motion",
      "date-fns",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-toast",
      "exceljs",
      "html2canvas",
      "jspdf",
      "jspdf-autotable",
      "@tanstack/react-virtual",
      "zustand",
      "xlsx",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "@supabase/supabase-js",
      "@supabase/ssr"
    ],
  },

  // Reviews and cart recovery moved inside the Store section; keep old links alive.
  // The app opens on Orders: staff spend their day there, and landing on the
  // dashboard first cost every launch its metrics RPCs and widgets for nothing.
  // The dashboard lives at /dashboard. Not permanent, so the choice can change.
  async redirects() {
    return [
      { source: '/', destination: '/orders', permanent: false },
      { source: '/reviews', destination: '/store/reviews', permanent: false },
      { source: '/recovery', destination: '/store/recovery', permanent: false },
      // The new Finances page lived here while in preview; it is /finances now (the query, e.g. ?tab=, carries over).
      { source: '/finances/new', destination: '/finances', permanent: false },
      // Shops & rules moved inside the till section; the Data Vault became a Settings section.
      { source: '/shops', destination: '/till/shops', permanent: false },
      { source: '/vault', destination: '/settings?section=vault', permanent: false },
      // The phone pages answer at the usual addresses only (rewrites below).
      { source: `/${PHONE_SEGMENT}/:path*`, destination: '/:path*', permanent: false },
    ];
  },

  // A phone gets the phone app's own page at the same address.
  async rewrites() {
    return { beforeFiles: phoneRewrites(), afterFiles: [], fallback: [] };
  },

  // Edge Caching Strategy
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      {
        // Cache fonts aggressively (immutable)
        source: '/fonts/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        // Cache images aggressively (immutable)
        source: '/images/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        // General static assets
        source: '/(.*).(png|jpg|jpeg|svg|webp|ico)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
    ];
  },
};

const TEXTS_DIR = ".page-texts";

/**
 * Production builds send each page its own Arabic texts, not those of every
 * page (lib/page-texts/sort.ts). The build's worker processes read this file
 * again: they inherit the mark and use what the first one wrote.
 */
function withPageTexts(config: NextConfig): NextConfig {
  const out = join(process.cwd(), TEXTS_DIR);
  if (process.env.PAGE_TEXTS_SORTED !== "1" || !existsSync(join(out, "entries.json"))) {
    writeTexts(process.cwd(), out, readTexts(process.cwd()));
    process.env.PAGE_TEXTS_SORTED = "1";
  }
  const entries: Record<string, string> = JSON.parse(readFileSync(join(out, "entries.json"), "utf8"));
  return {
    ...config,
    turbopack: {
      ...config.turbopack,
      resolveAlias: { ...config.turbopack?.resolveAlias, "@/lib/page-texts": `./${TEXTS_DIR}/core.js` },
      rules: {
        ...config.turbopack?.rules,
        ...Object.fromEntries(Object.entries(entries).map(([entry, file]) => [
          // Brackets and parentheses are folder names here (app/(auth), [id]), not patterns.
          `./${entry.replace(/[()[\]]/g, "\\$&")}`,
          { loaders: [{ loader: "./lib/page-texts/loader.mjs", options: { texts: join(out, file) } }] },
        ])),
      },
    },
  };
}

import { withSentryConfig } from "@sentry/nextjs/config";

// org, project and the upload key come from SENTRY_ORG, SENTRY_PROJECT and
// SENTRY_AUTH_TOKEN, which the Sentry Vercel integration sets per project.
// With them, every production build creates a release named after the git
// commit and uploads source maps (then deletes them from the deploy), so
// stack traces show our real files and lines.
export default withSentryConfig((phase: string) => (phase === PHASE_PRODUCTION_BUILD ? withPageTexts(nextConfig) : nextConfig), {
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: { deleteSourcemapsAfterUpload: true },
  // Browser events go to our own /monitoring route (app/monitoring/route.ts),
  // so merchants' ad blockers do not drop them on the way to sentry.io.
  tunnelRoute: "/monitoring",
  // A Sentry outage or an expired upload key must not block a deploy: the
  // build still ships, and the warning is in the Vercel build log.
  errorHandler: (err) => {
    console.warn(`[sentry] release or source map upload failed: ${err.message}`);
  },
});
