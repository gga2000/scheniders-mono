import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { geistFontVars } from "./fonts/geist";
import "./globals.css";
// Fail-fast: validate all environment variables at app startup
import "@/lib/env";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { OverPagesHost } from "@/components/layout/over-pages";
import { PhoneRoute } from "@/components/layout/phone-route";
import { ChatRuntime } from "@/components/chat/chat-runtime";
import { SupportViewBanner } from "@/components/support/support-view-banner";
import { HelperHost } from "@/components/helper/helper-host";
import { SupportHost } from "@/components/support/support-host";
import { UpgradePanelHost } from "@/components/plans/upgrade-panel-host";
import { ConfirmEmailHost } from "@/components/auth/confirm-email-host";
import { DayBriefHost } from "@/components/day-brief/day-brief-host";
import { MerchantGuideHost } from "@/components/merchant-guide/merchant-guide-host";
import { ConnectionStatus } from "@/components/connection/connection-status";
import { OutboxSender } from "@/components/connection/outbox-sender";
import { PWAProvider } from "@/components/pwa/pwa-provider";
import { AuthProvider } from "@/components/auth/auth-provider";
import { CelebrationHost } from "@/components/celebrations/celebration-host";
import { NewOrderAlerts } from "@/components/orders/new-order-alerts";
import { AppDeviceLink } from "@/components/android/app-device-link";
import { QueryProvider } from "@/components/providers/query-provider";
import { MotionProvider } from "@/components/providers/motion-provider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { LanguageProvider } from "@/components/providers/language-provider";
import { RoleProvider } from "@/components/providers/role-provider";
import { FinancialVisibilityProvider } from "@/components/providers/financial-visibility-provider";
import { DevServiceWorkerCleanup } from "@/components/pwa/dev-service-worker-cleanup";
import { Toaster } from "@/components/ui/toaster";
import { ErrorBoundary } from "@scheniders/ui/error-boundary";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { WebAnalytics } from "@/components/analytics/web-analytics";
import { BOOT_SCRIPT } from "@/lib/boot/script";
import { NAV_ACCENT_SCRIPT } from "@/lib/nav-accent";
import { SIDEBAR_SCRIPT } from "@/lib/sidebar-state";

export const metadata: Metadata = {
  title: "نظام فيرمي المتطور لإدارة الطلبات",
  description: "نظام فيرمي المتطور لإدارة الطلبات",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Fermi",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    // The browser tab icon: the Fermi mark in red on a white tile (Ali, 2026-11-29).
    // The 192/512 app icons stay in manifest.json for installing the app;
    // listed here they could win the tab on high-density screens.
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [
      { url: "/icons/icon-152.png", sizes: "152x152", type: "image/png" },
      { url: "/icons/icon-180.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabaseOrigin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
  return (
    <html lang="ar" suppressHydrationWarning>
      <head>
        {/* Starts the first-load read (lib/boot) while the page's code downloads:
            the server reads who the user is and the page's first figures.
            `async type="module"` runs it at once: a plain inline script waits
            for the stylesheets above it, over a second on a slow link. */}
        <script async type="module" dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        {/* The sidebar's saved accent and width land on <html> before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: NAV_ACCENT_SCRIPT + SIDEBAR_SCRIPT }} />
        {/* Preconnect to the Supabase origin so DNS + TLS overlap with JS parse
            on cold loads — the first request (auth/orders/metrics) fires immediately. */}
        <link rel="preconnect" href={supabaseOrigin} crossOrigin="anonymous" />
        <link rel="dns-prefetch" href={supabaseOrigin} />
        {/* PWA Meta Tags */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Fermi" />
        <link rel="apple-touch-icon" href="/icons/icon-180.png" />
        <link rel="apple-touch-startup-image" href="/icons/splash.png" />
      </head>
      <body
        style={geistFontVars}
        className="antialiased selection:bg-pastel-yellow selection:text-black"
      >
        <ErrorBoundary name="Root">
          <AuthProvider>
            <QueryProvider>
              {/* The order book is NOT mounted here: the routes that show orders
                  mount <OrdersProvider> in their own layouts. Only the
                  new-order alert stays app-wide (inside the language provider below). */}
              <PWAProvider>
                <ThemeProvider
                  attribute="class"
                  defaultTheme="light"
                  enableSystem
                  enableColorScheme
                  disableTransitionOnChange
                >
                  <RoleProvider>
                    <FinancialVisibilityProvider>
                      <LanguageProvider>
                        <MotionProvider>
                        <PhoneRoute>
                        {/* Inside the Fermi Android app: links the phone so new orders ring it. */}
                        <AppDeviceLink />
                        <SupportViewBanner />
                        {/* App-wide new-order pop-up, worded in the app language. */}
                        <NewOrderAlerts />
                        <DashboardLayout>
                          {children}
                          <ChatRuntime />
                          {/* Goal reached and the first order ever, in the corner, once. */}
                          <CelebrationHost />
                          <SupportHost />
                          <HelperHost />
                          {/* The one upgrade panel: a locked tool or a reached limit opens it. */}
                          <UpgradePanelHost />
                          <Suspense fallback={null}>
                            <MerchantGuideHost />
                          </Suspense>
                          {/* The card on the first open of the day. */}
                          <DayBriefHost />
                        </DashboardLayout>
                        {/* Outside the frame: a phone's setup screen stands in its place, and its line opens this window too. */}
                        <ConfirmEmailHost />
                        {/* Inside the language provider so toast chrome
                            (the close button's name) follows the app language. */}
                        <OverPagesHost />
                        <Toaster />
                        <ConnectionStatus />
                        <OutboxSender />
                        </PhoneRoute>
                        </MotionProvider>
                      </LanguageProvider>
                    </FinancialVisibilityProvider>
                  </RoleProvider>
                </ThemeProvider>
              </PWAProvider>
            </QueryProvider>
          </AuthProvider>
        </ErrorBoundary>
        <SpeedInsights />
        <WebAnalytics />
        <DevServiceWorkerCleanup />
      </body>
    </html>
  );
}
