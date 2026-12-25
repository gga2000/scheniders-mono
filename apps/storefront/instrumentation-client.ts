import { startCheckoutBotCheck } from "@/lib/checkout-bot-client";

// Invisible bot check on order submission (no puzzle for the shopper).
startCheckoutBotCheck();

// Sentry loads only once the page is idle, in its own chunk, so it never
// competes with the first paint on a mid-range phone over Iraqi mobile data
// and stays out of the shared-runtime bundle budget. Errors thrown before it
// loads are not reported; server errors are unaffected (instrumentation.ts).
function loadSentry() {
  void Promise.all([import("@/lib/sentry-browser"), import("@scheniders/shared/sentry-scrub")]).then(
    ([Sentry, { baseSentryOptions, STORE_CHECKOUT_TRANSACTION }]) => {
      Sentry.init({
        ...baseSentryOptions({
          app: "storefront",
          dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
          vercelEnv: process.env.NEXT_PUBLIC_VERCEL_ENV,
          // Enough page loads for real-phone Web Vitals (LCP, INP) per store.
          tracesSampleRate: 0.25,
          // Every checkout page load: slow checkouts lose orders.
          alwaysTrace: STORE_CHECKOUT_TRANSACTION,
        }),
      });
      (globalThis as { Sentry?: Pick<typeof Sentry, "captureMessage"> }).Sentry = {
        captureMessage: Sentry.captureMessage,
      };
    },
  );
}

if (typeof window !== "undefined") {
  if ("requestIdleCallback" in window) window.requestIdleCallback(loadSentry, { timeout: 5000 });
  else setTimeout(loadSentry, 3000);
}
