// apps/platform/lib/report-error.ts
//
// Error reporting for any module that can run in the browser.
//
// The Sentry browser SDK is heavy even without its unused parts
// (lib/sentry-browser.ts). A static
// `import * as Sentry from "@sentry/nextjs"` in a client module puts it on
// every page's first load, and an eager dynamic import still downloads and
// runs it alongside the page's own scripts: on a slow link that held the
// dashboard's first data call back by about a second. So the SDK loads here,
// once, either when the page has gone idle (instrumentation-client.ts) or on
// the first report, whichever comes first. Server-only modules (app/api, MCP
// tools, crons) keep their static import; lib/client-sentry.guard.test.ts
// holds the line.

import type { SentryIdentity } from "@/lib/sentry-identity";

type SentrySdk = typeof import("@/lib/sentry-browser");
type CaptureContext = Parameters<SentrySdk["captureException"]>[1];

let sdk: Promise<SentrySdk> | undefined;
let loaded: SentrySdk | undefined;
let identity: SentryIdentity | undefined;

function applyIdentity(Sentry: SentrySdk, next: SentryIdentity): void {
    Sentry.setUser(next.user);
    Sentry.setTag("tenant_id", next.tags.tenant_id);
    Sentry.setTag("user_role", next.tags.user_role);
}

/** The SDK, downloaded and initialised once. The first call starts the download. */
export function loadSentry(): Promise<SentrySdk> {
    sdk ??= Promise.all([import("@/lib/sentry-browser"), import("@scheniders/shared/sentry-scrub")]).then(
        ([Sentry, { baseSentryOptions }]) => {
            Sentry.init(
                baseSentryOptions({
                    app: "platform",
                    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
                    vercelEnv: process.env.NEXT_PUBLIC_VERCEL_ENV,
                    tracesSampleRate: 0.5,
                }),
            );
            if (identity) applyIdentity(Sentry, identity);
            loaded = Sentry;
            return Sentry;
        },
        // The download failed (the line dropped). Forget it, so the next
        // report tries again instead of failing for the rest of the visit.
        (loadError: unknown) => {
            sdk = undefined;
            throw loadError;
        },
    );
    return sdk;
}

/**
 * Who is signed in, for every report this page sends. Kept until the SDK
 * loads; setting it never starts the download.
 */
export function setReportIdentity(next: SentryIdentity): void {
    identity = next;
    if (loaded) applyIdentity(loaded, next);
}

/**
 * A failed Supabase request comes back as a plain object ({ message, details,
 * hint, code }), not an Error, so it carries no stack. Sentry built one where
 * it was captured, inside the `.then` below, so every such failure from every
 * screen grouped as one issue under this file (SCHENIDERS-17 held an orders
 * count, a Shield read and a lock handover). Made into an Error here, before
 * anything waits, its stack starts at the caller, and each failure groups
 * where it happened. Other values go to Sentry as they are.
 */
export function asReportable(error: unknown): unknown {
    if (error instanceof Error || typeof error !== "object" || error === null) return error;
    const { message, code } = error as { message?: unknown; code?: unknown };
    if (typeof message !== "string") return error;
    return new Error(typeof code === "string" && code !== "" ? `${message} (${code})` : message);
}

/** Send an exception to Sentry, with the same context argument as `Sentry.captureException`. */
export function reportError(error: unknown, context?: CaptureContext): void {
    const reportable = asReportable(error);
    loadSentry().then(
        (Sentry) => {
            Sentry.captureException(reportable, context);
        },
        // There is nowhere to send the report, so leave it in the console.
        (loadError: unknown) => console.error("[report-error] Sentry SDK did not load", loadError, error),
    );
}

/** The id of the last event this page sent, or undefined when it has sent none. */
export function lastReportedEventId(): string | undefined {
    return loaded?.lastEventId();
}
