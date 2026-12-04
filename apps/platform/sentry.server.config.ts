import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions } from "@scheniders/shared/sentry-scrub";

Sentry.init({
    ...baseSentryOptions({
        app: "platform",
        dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
        vercelEnv: process.env.VERCEL_ENV,
        tracesSampleRate: 0.5,
    }),
    integrations: [
        // Crons, webhooks and server actions report many failures with
        // console.error and a handled 500 rather than a throw. This turns each
        // of those into a Sentry event, so a broken job is seen, not just logged.
        Sentry.captureConsoleIntegration({ levels: ["error"] }),
        // Warnings and errors also go to Sentry Logs (scrubbed, 30 days, tied
        // to the request's trace); Vercel keeps runtime logs for a day.
        // console.log stays out: debug lines may name a customer.
        Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
    ],
});
