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
        Sentry.captureConsoleIntegration({ levels: ["error"] }),
        Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
    ],
});
