import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { withBotId } from "botid/next/config";
import { LINK_PREVIEW_BOTS } from "./lib/link-preview-bots";
import { SAFE_PARENT_ORIGINS } from "./lib/preview-origin";

// Only the store itself and the merchant admin's store-builder preview may
// frame a store page; any other site framing it is a clickjacking attempt.
const FRAME_ANCESTORS = [
  "'self'",
  ...SAFE_PARENT_ORIGINS,
  ...(process.env.NEXT_PUBLIC_PLATFORM_ORIGIN ? [process.env.NEXT_PUBLIC_PLATFORM_ORIGIN] : []),
].join(" ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: `frame-ancestors ${FRAME_ANCESTORS}` },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

/** A link sent to one customer (isPrivateLinkPath in @scheniders/shared): its URL holds the link's secret, so it is never a referrer and never indexed. */
const PRIVATE_LINK_HEADERS = [
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Robots-Tag", value: "noindex" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The drawn share pictures read their fonts from disk (lib/made-share-picture-render.ts, lib/price-list-cover-render.ts).
  outputFileTracingIncludes: {
    "/s/[[]tenant]/share-picture/made/*": ["./app/fonts/ibm-plex-sans-arabic/full-700.ttf"],
    "/s/[[]tenant]/share-picture/basket/**/*": ["./app/fonts/ibm-plex-sans-arabic/full-700.ttf"],
    "/s/[[]tenant]/share-picture/list/*/*": ["../../packages/sections/src/price-list/fonts/*/full*.ttf", "./app/fonts/ibm-plex-sans-arabic/full-700.ttf"],
  },
  // Readers that never run a page: their tags must be in the <head> they get.
  htmlLimitedBots: LINK_PREVIEW_BOTS,
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: "/:base*/:link(address|b|g)/:secret", headers: PRIVATE_LINK_HEADERS },
      // A customer's address link may offer «موقعي هسه»; no other page asks for a location.
      {
        source: "/:base*/address/:token",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()" }],
      },
      // The landing page's films, fonts and icons sit in versioned folders
      // (public/landing/v4: phone film, fonts, icons; public/landing/v5: the
      // desktop film): a change ships under a new folder, so a copy never
      // goes stale and the film frames are fetched once.
      {
        source: "/landing/v4/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/landing/v5/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // The icon font: its file name holds its own hash (lib/icon-font.ts).
      {
        source: "/icon-font/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // Letters that belong to one look (public/look-fonts/<font>-<version>).
      {
        source: "/look-fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // The features page's images and link preview, versioned the same way
      // (public/features/v1).
      {
        source: "/features/v1/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  transpilePackages: ["@scheniders/sections", "@scheniders/shared", "@scheniders/supabase"],
  images: {
    // Next image optimization is on so storefronts get avif/webp +
    // responsive srcsets. Supabase Storage serves the originals through
    // a CDN; Next's optimizer then transcodes per request.
    remotePatterns: [
      {
        protocol: "https",
        // This project's own storage only: any other project's files would be
        // resized and served from the shops' addresses at our cost.
        hostname: "sduvpgqwhxragxtxztur.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        // YouTube video thumbnails, for the click-to-play facade in
        // `video_block`. Only the thumbnail path — the player itself is
        // loaded by the browser from YouTube on click, not through here.
        protocol: "https",
        hostname: "i.ytimg.com",
        pathname: "/vi/**",
      },
    ],
    formats: ["image/avif", "image/webp"],
    deviceSizes: [320, 390, 640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
};

// org, project and the upload key come from SENTRY_ORG, SENTRY_PROJECT and
// SENTRY_AUTH_TOKEN, which the Sentry Vercel integration sets per project.
// With them, every production build creates a release named after the git
// commit and uploads source maps (then deletes them from the deploy).
export default withSentryConfig(withBotId(nextConfig), {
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
