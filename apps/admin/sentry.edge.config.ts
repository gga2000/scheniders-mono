import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions } from "@scheniders/shared/sentry-scrub";
import { dropSessionGone } from "@/lib/session-gone";

const base = baseSentryOptions({
  app: "admin",
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  vercelEnv: process.env.VERCEL_ENV,
  // Staff only: few enough requests to trace them all.
  tracesSampleRate: 1,
});

Sentry.init({
  ...base,
  // A refused refresh of an ended session is "signed out", not a fault.
  beforeSend: dropSessionGone<Sentry.ErrorEvent>(base.beforeSend),
  integrations: [
    // Server code reports most failures with console.error and a handled
    // response rather than a throw; this makes each one a Sentry event.
    Sentry.captureConsoleIntegration({ levels: ["error"] }),
    // Warnings and errors also go to Sentry Logs, scrubbed and tied to the
    // request's trace.
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});
