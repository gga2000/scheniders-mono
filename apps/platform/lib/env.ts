import { z } from "zod";
import { parseProviderBaseUrls, providerBaseUrlSchema, type RawEnv } from "@scheniders/shared/provider-base-url";
import { publicEnv } from "@/lib/env-public";

/**
 * Environment Variable Validation
 *
 * Fail-fast schema validation for all environment variables.
 * If any required variable is missing or malformed, the app
 * will throw immediately at import time — preventing silent
 * runtime failures.
 *
 * Usage:
 *   import { env } from "@/lib/env";
 *   const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
 */

// =============================================
// SERVER ENV (only available server-side)
// =============================================

// A comma-separated list of tenant uuids. Validated here so a typo fails the
// boot instead of silently enabling nobody, or the wrong tenant.
const tenantIdList = z
    .string()
    .refine(
        (v) =>
            v
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
                .every((s) => z.string().uuid().safeParse(s).success),
        "must be a comma-separated list of tenant uuids",
    );

// Same list, or "*" for every store (see lib/tenant-allowlist).
const tenantIdListOrAll = z
    .string()
    .refine(
        (v) => v.trim() === "*" || tenantIdList.safeParse(v).success,
        'must be "*" or a comma-separated list of tenant uuids',
    );

const serverSchema = z.object({
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    // Cloudflare Turnstile secret for server-side token checks (lib/turnstile).
    // Unset = the check is skipped (dev and previews).
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
    // Staged webhook auth: "monitor" (default) processes unauthenticated
    // requests and logs them; "enforce" refuses them. Per-provider overrides
    // win over the global flag.
    WEBHOOK_AUTH_MODE: z.enum(["monitor", "enforce"]).optional(),
    INTERAKT_WEBHOOK_AUTH_MODE: z.enum(["monitor", "enforce"]).optional(),
    WEBHOOK_LOGGING_ENABLED: z.enum(["true", "false"]).optional(),
    CRON_SECRET: z.string().min(1).optional(),
    QSTASH_TOKEN: z.string().min(1).optional(),
    // Custom domains: the platform adds a merchant's verified domain to the
    // storefront's Vercel project so it is routed and gets an SSL certificate.
    VERCEL_API_TOKEN: z.string().min(1).optional(),
    VERCEL_STOREFRONT_PROJECT_ID: z.string().min(1).optional(),
    VERCEL_TEAM_ID: z.string().min(1).optional(),
    QSTASH_CURRENT_SIGNING_KEY: z.string().min(1).optional(),
    QSTASH_NEXT_SIGNING_KEY: z.string().min(1).optional(),
    INTERAKT_API_KEY: z.string().min(1).optional(),
    INTERAKT_WEBHOOK_SECRET: z.string().min(1).optional(),
    WASEET_USERNAME: z.string().min(1).optional(),
    WASEET_PASSWORD: z.string().min(1).optional(),
    // Prime courier API: Scheniders' integrated-system account (lib/prime).
    // Prime issues a separate host and login per environment (test / production).
    PRIME_API_BASE_URL: z.string().url().startsWith("https://").optional(),
    PRIME_SYSTEM_CODE: z.string().min(1).optional(),
    PRIME_PASSWORD: z.string().min(1).optional(),
    PRIME_INITIAL_TOKEN: z.string().min(1).optional(),
    // Qi Card payment gateway (wallet top-ups). Sandbox host while testing:
    // https://uat-sandbox-3ds-api.qi.iq/api/v1
    QI_API_BASE_URL: z.string().url().startsWith("https://").optional(),
    QI_TERMINAL_ID: z.string().min(1).optional(),
    QI_USERNAME: z.string().min(1).optional(),
    QI_PASSWORD: z.string().min(1).optional(),
    // Qi's RSA public key (PEM) for the X-Signature on its payment messages.
    QI_WEBHOOK_PUBLIC_KEY: z.string().includes("PUBLIC KEY").optional(),
    // Our AES-256 key (32 random bytes, base64) that seals saved Qi card
    // tokens before they reach the database. Without it (or with a malformed
    // one, see lib/qi/token-seal) shops cannot save a card; nothing else stops.
    QI_TOKEN_KEY: z.string().min(1).optional(),
    // Our AES-256 key (32 random bytes, base64) that seals the Prime app
    // password a store picks when it asks us for a new Prime account
    // (lib/prime/login-seal). Without it the new-account form is closed.
    PRIME_LOGIN_KEY: z.string().min(1).optional(),
    // Set by Vercel on every deployment. The Prime webhook is registered only
    // from Production, at the project's production domain (lib/prime/webhook).
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
    VERCEL_PROJECT_PRODUCTION_URL: z.string().min(1).optional(),
    GEMINI_API_KEY: z.string().min(1).optional(),
    // Fermi's own Meta business that merchants share their ad account with
    // ("share with Fermi", lib/meta-ads-partner), and a token of a system
    // user there (business_management + ads_read). Both unset = the share
    // way stays hidden and shops paste their own token.
    META_PARTNER_BUSINESS_ID: z.string().regex(/^\d{5,20}$/).optional(),
    META_PARTNER_ACCESS_TOKEN: z.string().min(21).optional(),
    // The most paid requests to Google's Gemini API the whole platform makes
    // in a day, every store and every reader together. It counts requests,
    // not reads: a slow read that also asks the second model is two.
    // lib/gemini-budget holds the default used while this is unset.
    GEMINI_DAILY_CALL_CAP: z.coerce.number().int().min(1).max(10_000_000).optional(),
    // The most calls to Anthropic's API (store copy and product copy
    // together) the whole platform makes in a day. lib/anthropic-budget
    // holds the default used while this is unset.
    ANTHROPIC_DAILY_CALL_CAP: z.coerce.number().int().min(1).max(1_000_000).optional(),
    // Shops whose phone app offers professional photos made by an AI
    // (lib/product-photos/ai). Unset = nobody; "*" = every shop. Each photo
    // costs us money; the database caps how many a shop and a day may have.
    AI_PHOTO_TENANT_IDS: tenantIdListOrAll.optional(),
    // The AI that makes those photos. Unset = "google", paid through
    // GEMINI_API_KEY. "muse" is Meta's, through the Vercel AI Gateway, paid
    // from the Vercel team's prepaid AI balance.
    AI_PHOTO_PROVIDER: z.enum(["google", "muse"]).optional(),
    // Who we are to the AI Gateway, on a developer's machine only (`vercel env
    // pull`). A deployed function gets it as a header of each request.
    VERCEL_OIDC_TOKEN: z.string().min(1).optional(),
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    // Fermi's helper for merchants (lib/helper): "true" opens it to the shops
    // switched on in helper_settings. Unset = off for everyone.
    FERMI_HELPER_ENABLED: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
    // PostHog, where the Claude connector's tool calls are counted
    // (lib/mcp/analytics): the project's public key and the address of its
    // region. Both or nothing is counted.
    POSTHOG_PROJECT_TOKEN: z.string().startsWith("phc_").optional(),
    POSTHOG_HOST: z.string().url().optional(),
    TELEGRAM_BOT_TOKEN: z.string().min(1).optional(),
    TELEGRAM_WEBHOOK_SECRET: z.string().min(1).optional(),
    // Tenants whose STOREFRONT orders get the instant WhatsApp confirmation
    // (app/api/webhooks/storefront-order). Interakt is one global sender, so
    // list only tenants whose customers expect messages from that number.
    STOREFRONT_WA_CONFIRM_TENANT_IDS: tenantIdListOrAll.optional(),
    // Stores allowed to send ANY WhatsApp through the one platform Interakt
    // number (INTERAKT_API_KEY). Unset = nobody sends; "*" = every store (the
    // order templates name the sending store and give its own WhatsApp).
    INTERAKT_SENDER_TENANT_IDS: tenantIdListOrAll.optional(),
    // Stores allowed to use the one platform Al-Waseet account (WASEET_USERNAME).
    // Unset = nobody: its invoices, parcels and city map belong to whoever
    // owns that account, never to every store on the platform.
    WASEET_SHARED_ACCOUNT_TENANT_IDS: tenantIdList.optional(),
});

// =============================================
// VALIDATION
// =============================================

function validateEnv() {
    // Server vars are only validated on the server side
    let serverVars: z.infer<typeof serverSchema> = {};
    if (typeof window === "undefined") {
        // Convert empty strings to undefined so .optional() works correctly
        const orUndef = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);
        const serverResult = serverSchema.safeParse({
            SUPABASE_SERVICE_ROLE_KEY: orUndef(process.env.SUPABASE_SERVICE_ROLE_KEY),
            TURNSTILE_SECRET_KEY: orUndef(process.env.TURNSTILE_SECRET_KEY),
            WEBHOOK_AUTH_MODE: orUndef(process.env.WEBHOOK_AUTH_MODE),
            INTERAKT_WEBHOOK_AUTH_MODE: orUndef(process.env.INTERAKT_WEBHOOK_AUTH_MODE),
            WEBHOOK_LOGGING_ENABLED: orUndef(process.env.WEBHOOK_LOGGING_ENABLED),
            CRON_SECRET: orUndef(process.env.CRON_SECRET),
            QSTASH_TOKEN: orUndef(process.env.QSTASH_TOKEN),
            VERCEL_API_TOKEN: orUndef(process.env.VERCEL_API_TOKEN),
            VERCEL_STOREFRONT_PROJECT_ID: orUndef(process.env.VERCEL_STOREFRONT_PROJECT_ID),
            VERCEL_TEAM_ID: orUndef(process.env.VERCEL_TEAM_ID),
            QSTASH_CURRENT_SIGNING_KEY: orUndef(process.env.QSTASH_CURRENT_SIGNING_KEY),
            QSTASH_NEXT_SIGNING_KEY: orUndef(process.env.QSTASH_NEXT_SIGNING_KEY),
            INTERAKT_API_KEY: orUndef(process.env.INTERAKT_API_KEY),
            INTERAKT_WEBHOOK_SECRET: orUndef(process.env.INTERAKT_WEBHOOK_SECRET),
            WASEET_USERNAME: orUndef(process.env.WASEET_USERNAME),
            WASEET_PASSWORD: orUndef(process.env.WASEET_PASSWORD),
            PRIME_API_BASE_URL: orUndef(process.env.PRIME_API_BASE_URL),
            PRIME_SYSTEM_CODE: orUndef(process.env.PRIME_SYSTEM_CODE),
            PRIME_PASSWORD: orUndef(process.env.PRIME_PASSWORD),
            PRIME_INITIAL_TOKEN: orUndef(process.env.PRIME_INITIAL_TOKEN),
            QI_API_BASE_URL: orUndef(process.env.QI_API_BASE_URL),
            QI_TERMINAL_ID: orUndef(process.env.QI_TERMINAL_ID),
            QI_USERNAME: orUndef(process.env.QI_USERNAME),
            QI_PASSWORD: orUndef(process.env.QI_PASSWORD),
            QI_WEBHOOK_PUBLIC_KEY: orUndef(process.env.QI_WEBHOOK_PUBLIC_KEY?.replace(/\\n/g, "\n")),
            QI_TOKEN_KEY: orUndef(process.env.QI_TOKEN_KEY),
            PRIME_LOGIN_KEY: orUndef(process.env.PRIME_LOGIN_KEY),
            VERCEL_ENV: orUndef(process.env.VERCEL_ENV),
            VERCEL_PROJECT_PRODUCTION_URL: orUndef(process.env.VERCEL_PROJECT_PRODUCTION_URL),
            GEMINI_API_KEY: orUndef(process.env.GEMINI_API_KEY),
            META_PARTNER_BUSINESS_ID: orUndef(process.env.META_PARTNER_BUSINESS_ID),
            META_PARTNER_ACCESS_TOKEN: orUndef(process.env.META_PARTNER_ACCESS_TOKEN),
            GEMINI_DAILY_CALL_CAP: orUndef(process.env.GEMINI_DAILY_CALL_CAP),
            ANTHROPIC_DAILY_CALL_CAP: orUndef(process.env.ANTHROPIC_DAILY_CALL_CAP),
            AI_PHOTO_TENANT_IDS: orUndef(process.env.AI_PHOTO_TENANT_IDS),
            AI_PHOTO_PROVIDER: orUndef(process.env.AI_PHOTO_PROVIDER),
            VERCEL_OIDC_TOKEN: orUndef(process.env.VERCEL_OIDC_TOKEN),
            ANTHROPIC_API_KEY: orUndef(process.env.ANTHROPIC_API_KEY),
            FERMI_HELPER_ENABLED: orUndef(process.env.FERMI_HELPER_ENABLED),
            POSTHOG_PROJECT_TOKEN: orUndef(process.env.POSTHOG_PROJECT_TOKEN),
            POSTHOG_HOST: orUndef(process.env.POSTHOG_HOST),
            TELEGRAM_BOT_TOKEN: orUndef(process.env.TELEGRAM_BOT_TOKEN),
            TELEGRAM_WEBHOOK_SECRET: orUndef(process.env.TELEGRAM_WEBHOOK_SECRET),
            STOREFRONT_WA_CONFIRM_TENANT_IDS: orUndef(process.env.STOREFRONT_WA_CONFIRM_TENANT_IDS),
            INTERAKT_SENDER_TENANT_IDS: orUndef(process.env.INTERAKT_SENDER_TENANT_IDS),
            WASEET_SHARED_ACCOUNT_TENANT_IDS: orUndef(process.env.WASEET_SHARED_ACCOUNT_TENANT_IDS),
        });

        if (!serverResult.success) {
            const formatted = serverResult.error.flatten().fieldErrors;
            const messages = Object.entries(formatted)
                .map(([key, errors]) => `  ${key}: ${errors?.join(", ")}`)
                .join("\n");
            throw new Error(
                `❌ Invalid server environment variables:\n${messages}\n\nPlease check your .env.local file.`
            );
        }

        serverVars = serverResult.data;
    }

    return {
        ...publicEnv,
        ...serverVars,
    };
}

export const env = validateEnv();

// =============================================
// PROVIDER BASE URLS (PKG-00 approach 6a)
// =============================================

/**
 * Every outbound provider client takes its host from here, so e2e, restore
 * drills and load tests can point it at the provider mock. Env var name → the
 * real host used when the variable is unset. Values are validated by
 * `parseProviderBaseUrls`: https (or http://localhost outside Production), and
 * only the real host when `VERCEL_ENV=production`.
 */
export const PLATFORM_PROVIDER_DEFAULTS = {
    INTERAKT_API_BASE_URL: "https://api.interakt.ai",
    QSTASH_URL: "https://qstash-us-east-1.upstash.io",
    TELEGRAM_API_BASE_URL: "https://api.telegram.org",
    WASEET_API_BASE_URL: "https://api.alwaseet-iq.net",
    GEMINI_API_BASE_URL: "https://generativelanguage.googleapis.com",
    ANTHROPIC_API_BASE_URL: "https://api.anthropic.com",
    AI_GATEWAY_BASE_URL: "https://ai-gateway.vercel.sh",
} as const;

export function parsePlatformProviderBaseUrls(raw: RawEnv) {
    const d = PLATFORM_PROVIDER_DEFAULTS;
    return parseProviderBaseUrls(raw, (production) =>
        z.object({
            INTERAKT_API_BASE_URL: providerBaseUrlSchema(d.INTERAKT_API_BASE_URL, production),
            QSTASH_URL: providerBaseUrlSchema(d.QSTASH_URL, production),
            TELEGRAM_API_BASE_URL: providerBaseUrlSchema(d.TELEGRAM_API_BASE_URL, production),
            WASEET_API_BASE_URL: providerBaseUrlSchema(d.WASEET_API_BASE_URL, production),
            GEMINI_API_BASE_URL: providerBaseUrlSchema(d.GEMINI_API_BASE_URL, production),
            ANTHROPIC_API_BASE_URL: providerBaseUrlSchema(d.ANTHROPIC_API_BASE_URL, production),
            AI_GATEWAY_BASE_URL: providerBaseUrlSchema(d.AI_GATEWAY_BASE_URL, production),
        }),
    );
}

/**
 * Validated at import, like `env`, so a bad or refused value fails the boot
 * instead of the first outbound call. Provider clients run on the server only;
 * a browser bundle that pulls this module in gets the real hosts, never a
 * value read from the browser's `process` polyfill.
 */
export const providerBaseUrls = parsePlatformProviderBaseUrls(
    typeof window === "undefined" ? process.env : {},
);

export type Env = ReturnType<typeof validateEnv>;
