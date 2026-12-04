import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions, STORE_CHECKOUT_TRANSACTION } from "@scheniders/shared/sentry-scrub";

Sentry.init({
  ...baseSentryOptions({
    app: "storefront",
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    vercelEnv: process.env.VERCEL_ENV,
    tracesSampleRate: 0.2,
    // Every checkout: a lost order costs more than the few traces it takes.
    alwaysTrace: STORE_CHECKOUT_TRANSACTION,
  }),
  integrations: [
    // Server code reports most failures with console.error and a handled
    // response rather than a throw; this makes each one a Sentry event.
    Sentry.captureConsoleIntegration({ levels: ["error"] }),
    // Warnings and errors also go to Sentry Logs, scrubbed and tied to the
    // request's trace. console.log stays out: debug lines may name a shopper.
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});

// packages/sections reports dropped sections through `globalThis.Sentry`
// (it has no @sentry dependency of its own); see sections/src/_report.ts.
(globalThis as { Sentry?: Pick<typeof Sentry, "captureMessage"> }).Sentry = { captureMessage: Sentry.captureMessage };
