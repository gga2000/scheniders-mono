import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

// The internal admin app is never embedded anywhere, and no page from another
// site keeps a handle on a console tab: a storefront or chat opened from here,
// or a page that opened the console, cannot reach back into it. The content
// security policy, framing rule included, comes from the middleware alone,
// with a nonce for each answer (lib/csp.ts).
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  transpilePackages: ["@scheniders/shared", "@scheniders/ui"],
  // Node loads the workbook reader itself: its zip reader names an optional
  // Amazon S3 package that we do not have, and a bundled copy fails the build on it.
  serverExternalPackages: ["exceljs"],
  // Staff and shop pictures are uploads of any size; ThumbImg asks for them at
  // the size they are shown. Only our own public storage goes through here.
  images: {
    remotePatterns: [
      {
        protocol: "https",
        // This project's own storage only, as in packages/ui/src/thumb-img.tsx.
        hostname: "sduvpgqwhxragxtxztur.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
    // An uploaded picture never changes under its address (every upload gets a new
    // name), so a resized copy stays good for a month instead of being made again
    // every four hours.
    minimumCacheTTL: 60 * 60 * 24 * 31,
  },
  experimental: {
    // Off on purpose: with it on, a deploy can go live with an old globals.css.
    // The reason is written in apps/platform/next.config.ts.
    turbopackFileSystemCacheForBuild: false,
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "framer-motion",
      "@radix-ui/react-dialog",
      "@radix-ui/react-popover",
      "zustand",
      "sonner",
      "@supabase/supabase-js",
      "@supabase/ssr",
    ],
  },
  turbopack: {},
};

// org, project and the upload key come from SENTRY_ORG, SENTRY_PROJECT and
// SENTRY_AUTH_TOKEN, which the Sentry Vercel integration sets per project.
// With them, every production build creates a release named after the git
// commit and uploads source maps (then deletes them from the deploy).
export default withSentryConfig(nextConfig, {
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: { deleteSourcemapsAfterUpload: true },
  // A Sentry outage or an expired upload key must not block a deploy: the
  // build still ships, and the warning is in the Vercel build log.
  errorHandler: (err) => {
    console.warn(`[sentry] release or source map upload failed: ${err.message}`);
  },
});
