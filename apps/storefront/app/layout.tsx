import type { Metadata } from "next";
import { brandFontFirstPaintVars, brandFontVars } from "./fonts/brand-fonts";
import { ICON_FONT_CSS } from "@/lib/icon-font";
import { brandFontNoScriptCss, brandFontReleaseScript } from "@/lib/brand-font-release";
import "./globals.css";
import { earlyFormScript } from "@scheniders/sections/helpers/early-form";
import { earlyStepsScript } from "@scheniders/sections/helpers/early-steps";
import { dealCoverScript } from "@scheniders/sections/helpers/deal-cover";
import { WebAnalytics } from "@/components/analytics/web-analytics";

export const metadata: Metadata = {
  // The fallback for a page with no store of its own; a store's pages name
  // the shop (see app/s/[tenant]/layout.tsx).
  title: "Fermi",
  // Named here, not left to Next's app/icon files: Next lists those on every
  // page, ahead of the shop's own icon, and Google took ours.
  icons: {
    icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icon.png", type: "image/png" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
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
        {/* Keeps what a shopper types or orders before the page's scripts
            run: see packages/sections/src/helpers/early-form.ts. */}
        <script dangerouslySetInnerHTML={{ __html: earlyFormScript() + earlyStepsScript() }} />
        {/* The icon font, from our own address: see lib/icon-font.ts. */}
        <style dangerouslySetInnerHTML={{ __html: ICON_FONT_CSS }} />
      </head>
      <body>
        {children}
        <WebAnalytics />
      </body>
    </html>
  );
}
