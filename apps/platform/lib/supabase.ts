import { createBrowserClient } from '@supabase/ssr';
import { env } from '@/lib/env';
import { diag } from '@/lib/diag';
import { perfTrace } from '@/lib/perf-trace';
import { togetherFetch } from '@/lib/together';
import { noteServerAnswered, noteServerUnreachable, setConnectionProbe } from '@/lib/connection';

// =============================================
// JWT UTILITIES
// =============================================

/**
 * Decode a JWT's `exp` claim without any library.
 * Returns the expiry as a Unix timestamp in SECONDS, or null if decoding fails.
 */
export function getJwtExpiry(token: string): number | null {
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return null;
        let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        const payload = JSON.parse(atob(b64));
        return typeof payload.exp === 'number' ? payload.exp : null;
    } catch {
        return null;
    }
}

// =============================================
// STORED SESSION ACCESS
// =============================================

/**
 * Read the Supabase session directly from localStorage, bypassing the
 * client's potentially-hung initialization. Used to bootstrap auth state
 * and inject auth headers before _initialize() completes.
 */
export function getStoredSupabaseSession(): {
    user: { id: string; email?: string };
    access_token: string;
    refresh_token: string;
} | null {
    // Sessions moved from localStorage to cookies (createBrowserClient), so there
    // is no synchronously-readable token here anymore. Auth now bootstraps via
    // supabase.auth.onAuthStateChange (INITIAL_SESSION). Kept as a no-op export so
    // the auth-provider's optional fast-path simply skips and relies on the event.
    return null;
}

// =============================================
// SUPABASE BROWSER CLIENT (cookie-based @supabase/ssr)
// =============================================

//
// Cookie-based sessions make the session visible to the Next.js server
// (middleware, Server Components, Route Handlers), enabling server-side auth +
// token refresh. supabase-js still attaches the access token as an Authorization
// header on data requests, so the existing token-based API routes keep working.
//
// The old localStorage band-aids were removed with this migration:
//   • auth-header injection from localStorage (createBrowserClient handles auth)
//   • the connection pre-warm HEAD (it 401'd and cost ~400ms)
//   • the /auth/v1/token fast-retry (token refresh now happens server-side in
//     middleware, off the client's stale socket)

// Global fetch timeout — still useful to keep a request from hanging forever on
// a stale TCP connection after device sleep.
const SUPABASE_FETCH_TIMEOUT_MS = 10_000;
// A file takes as long as the line needs: 5 MB at 300 kbit/s is over two
// minutes, and the ten seconds above cut every such upload.
const UPLOAD_TIMEOUT_MS = 180_000;

function timeoutFor(url: string, options: RequestInit | undefined): number {
    const method = options?.method?.toUpperCase();
    const sendsFile = (method === "POST" || method === "PUT") && /\/storage\/v1\/object\/(?!sign\/|list\/)/.test(url);
    return sendsFile ? UPLOAD_TIMEOUT_MS : SUPABASE_FETCH_TIMEOUT_MS;
}

/**
 * Why the timeout aborted a request. A bare abort() reported only "signal is
 * aborted without reason", the same as a cancel, so a report could not say
 * which it was. The name stays AbortError on purpose: postgrest-js re-sends a
 * failed GET up to 3 times unless it was aborted, and readPage
 * (order-repository) owns the one re-send instead.
 */
export function supabaseTimeoutReason(timeoutMs = SUPABASE_FETCH_TIMEOUT_MS): DOMException {
    return new DOMException(`Supabase request timed out after ${timeoutMs / 1000}s`, "AbortError");
}

/** Statuses the gateway gives when nothing behind it answered: the line is up, the server is not. */
const NO_ANSWER_STATUSES = new Set([502, 503, 504, 522, 523, 524]);

/** Sends the reads of one moment as one request to our own address. */
const sendTogether = togetherFetch(env.NEXT_PUBLIC_SUPABASE_URL);

/** Every Supabase request of this browser: never cached, never hanging, and telling lib/connection how it went. */
const supabaseFetch: typeof fetch = (url, options) => {
    const _t = performance.now();
    const urlStr = typeof url === 'string' ? url : (url instanceof Request ? url.url : 'unknown');
    const shortUrl = urlStr.split('?')[0].replace(/https?:\/\/[^/]+/, '');

    const controller = new AbortController();
    const callerSignal = options?.signal;
    if (callerSignal) {
        if (callerSignal.aborted) controller.abort();
        else callerSignal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    const timeoutMs = timeoutFor(urlStr, options);
    const timeoutId = setTimeout(() => {
        diag.warn(`[Supabase:Fetch] TIMEOUT after ${timeoutMs}ms url=${shortUrl}`);
        controller.abort(supabaseTimeoutReason(timeoutMs));
    }, timeoutMs);

    diag.log(`[Supabase:Fetch] START url=${shortUrl} method=${options?.method ?? 'GET'}`);
    const traceId = perfTrace.requestStart(urlStr, options);

    const init: RequestInit = { ...options, signal: controller.signal, cache: 'no-store' };
    return (typeof url === 'string' ? sendTogether(url, init) : fetch(url, init))
        .then(response => {
            if (NO_ANSWER_STATUSES.has(response.status)) noteServerUnreachable();
            else noteServerAnswered();
            perfTrace.requestDone(traceId, response);
            diag.log(`[Supabase:Fetch] DONE url=${shortUrl} status=${response.status} took=${(performance.now() - _t).toFixed(1)}ms`);
            return response;
        })
        .catch(err => {
            if (!callerSignal?.aborted) noteServerUnreachable();
            perfTrace.requestDone(traceId, null);
            diag.error(`[Supabase:Fetch] FAILED url=${shortUrl} err=${err instanceof Error ? err.message : err} took=${(performance.now() - _t).toFixed(1)}ms`);
            throw err;
        })
        .finally(() => clearTimeout(timeoutId));
};

export const supabase = createBrowserClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { global: { fetch: supabaseFetch } }
);

// While the line is down, the auth server's own health page says when it is
// back: it reads nothing from the database.
setConnectionProbe(() =>
    supabaseFetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY } })
        .catch(() => undefined /* still down: supabaseFetch already said so */));

// =============================================
// CONNECTION HEALTH MONITORING
// =============================================

/**
 * Monitors Supabase connection health to detect stale connections
 * after device sleep/wake cycles or prolonged inactivity.
 */
export class SupabaseConnectionMonitor {
    private static lastHealthCheck: number = 0;

    static async checkConnectionHealth(): Promise<{
        isHealthy: boolean;
        latency: number;
        timestamp: number;
        error?: string;
    }> {
        const startTime = performance.now();
        const HEALTH_CHECK_TIMEOUT = 5000;

        try {
            const queryPromise = supabase
                .from('user_profiles')
                .select('id')
                .limit(1);

            const timeoutPromise = new Promise<never>((_, reject) => {
                setTimeout(() => {
                    const latency = performance.now() - startTime;
                    diag.error(`[Diag:ConnHealth] PING_TIMEOUT latency=${latency.toFixed(1)}ms timeout=${HEALTH_CHECK_TIMEOUT}ms`);
                    reject(new Error(`Health check timed out after ${HEALTH_CHECK_TIMEOUT}ms`));
                }, HEALTH_CHECK_TIMEOUT);
            });

            const { error } = await Promise.race([queryPromise, timeoutPromise]);

            const latency = performance.now() - startTime;
            const timeSinceLastCheck = Date.now() - this.lastHealthCheck;

            diag.log(`[Diag:ConnHealth] PING latency=${latency.toFixed(1)}ms success=${!error} timeSinceLastCheck=${timeSinceLastCheck}ms`);

            this.lastHealthCheck = Date.now();

            if (latency > 1000 && !error) {
                diag.warn(`[Diag:ConnHealth] SLOW_CONNECTION latency=${latency.toFixed(1)}ms threshold=1000ms`);
            }

            return {
                isHealthy: !error,
                latency,
                timestamp: Date.now(),
                error: error?.message
            };
        } catch (err) {
            const latency = performance.now() - startTime;
            diag.error(`[Diag:ConnHealth] PING_FAILED latency=${latency.toFixed(1)}ms err=${err instanceof Error ? err.message : err}`);

            return {
                isHealthy: false,
                latency,
                timestamp: Date.now(),
                error: err instanceof Error ? err.message : 'Unknown error'
            };
        }
    }
}

// =============================================
// RE-EXPORTS FROM CENTRALIZED TYPES
// =============================================
export type {
    Order,
    OrderItem,
    OrderStatus,
    OrderPriority,
    PaymentStatus,
    Blacklist,
    RejectionReason,
    OrderNote,
    OrderStatusHistory,
    FilterPreset,
    OrderFilters,
    MessageTemplate,
    FollowUpReminder,
    PrintBatch,
    RiskMetadata,
    DeliverySlot,
    OrderSource,
    OrderTagColor,
    AddressStatus,
    RiskLevel,
} from '@/types/order';

export type {
    Product,
    ProductVariant,
    ProductPriceHistory,
    StockStatus,
} from '@/types/product';

export { getStockStatus, getAvailableStock, formatStockCount } from '@/types/product';
