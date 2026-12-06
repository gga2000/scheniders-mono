import type { Metadata } from "next";
import { brandFontFirstPaintVars, brandFontVars } from "./fonts/brand-fonts";
import { brandFontNoScriptCss, brandFontReleaseScript } from "@/lib/brand-font-release";
import "./globals.css";
import { ICON_FONT_SUBSET_HREF } from "@scheniders/sections/helpers/icon-names";
import { dealCoverScript } from "@scheniders/sections/helpers/deal-cover";
import { WebAnalytics } from "@/components/analytics/web-analytics";

export const metadata: Metadata = {
  // The fallback for a page with no store of its own; a store's pages name
  // the shop (see app/s/[tenant]/layout.tsx).
  title: "Fermi",
  description: "فيرمي: نظام الطلبات للمتاجر الإلكترونية بالعراق. Fermi, the order system for online stores in Iraq.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // The deal cover script in <head> marks <html> before hydration
    // (helpers/deal-cover), so React must not flag that attribute.
    <html lang="ar" style={brandFontFirstPaintVars} suppressHydrationWarning>
      <head>
        {/* The brand fonts start downloading once the page's scripts are in,
            not at first layout, where they queue ahead of the scripts: see
            lib/brand-font-release.ts. */}
        <script dangerouslySetInnerHTML={{ __html: brandFontReleaseScript(brandFontVars) }} />
        <noscript>
          <style dangerouslySetInnerHTML={{ __html: brandFontNoScriptCss(brandFontVars) }} />
        </noscript>
        {/* A thank-you page with a post-purchase deal coming opens on the
            deal's night blue, not on the receipt the deal then covers: see
            packages/sections/src/helpers/deal-cover.ts. */}
        <script dangerouslySetInnerHTML={{ __html: dealCoverScript() }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* Pin the variable icon font to the one instance actually used
            (wght 400, FILL 1 — see globals.css) and to the icon names the
            storefront ships (helpers/icon-names.ts) rather than the whole
            font; far smaller download. An icon outside the list loads the
            full font on demand (MaterialIcon). The preconnect
            above warms the connection so this render-blocking stylesheet
            resolves fast. `display=block`, not `swap`: this is a ligature
            font, so swapping in a fallback paints the icon NAMES
            ("shopping_bag") as text until the face arrives — a short
            invisible period is the correct trade for an icon font. */}
        <link
          rel="stylesheet"
          href={ICON_FONT_SUBSET_HREF}
        />
      </head>
      <body>
        {children}
        <WebAnalytics />
      </body>
    </html>
  );
}
