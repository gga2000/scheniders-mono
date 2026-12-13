import { createPrimeClient, primeConfigFromEnv, type PrimeClient } from "@/lib/prime/client";
import { primeSessionStore } from "@/lib/prime/session-store";

/**
 * The Prime client for server code. Kept apart from client.ts because order
 * screens in the browser import PRIME_LIMITS from there, and this module
 * reaches the database (the shared token in prime_system_session).
 */

let shared: { key: string; client: PrimeClient } | null = null;

/**
 * One client per warm server instance, so the JWT is reused between requests,
 * and one token for every instance. Null when Prime is not configured.
 */
export function getPrimeClient(): PrimeClient | null {
    const config = primeConfigFromEnv();
    if (!config) return null;
    const key = `${config.baseUrl}|${config.systemCode}`;
    if (!shared || shared.key !== key) {
        shared = { key, client: createPrimeClient(config, fetch, { session: primeSessionStore(config) }) };
    }
    return shared.client;
}
