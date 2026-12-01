import { NextResponse } from "next/server";
import { requireRequestCaller, type CallerOptions, type RequestCaller } from "@/lib/auth/require-request-caller";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { readNewTrialStore } from "@/lib/auth/new-trial-store";
import type { PermissionKey } from "@/lib/permissions";

type Meter = {
    /** Rate-limit bucket name, e.g. "ai-product-copy". */
    bucket: string;
    limit: number;
    windowSeconds: number;
    /**
     * Staff permission the caller must hold in the store. Checked before the
     * meter is charged, so a refused caller never spends the store's budget.
     */
    permission?: PermissionKey;
    /**
     * Each member's own share of the store's limit per window, so one member
     * (a viewer, say) cannot use up the whole store's allowance (audit C-09).
     * Charged before the store's meter, so a member past their share does not
     * spend the store's.
     */
    perUserLimit?: number;
    /**
     * A store on trial that opened less than a day ago gets half of `limit`
     * (audit C-02): anyone can sign up, and each fresh store used to get the
     * full paid allowance. The store's age is read once (one tenants read)
     * and handed back as `newTrial`, so the Gemini budget gives the same
     * store its trial share without reading it again.
     */
    halfForNewTrialStores?: boolean;
} & CallerOptions;

type AllowedCaller = Extract<RequestCaller, { ok: true }>;

/** A caller whose store's age was read: `newTrial` is a store on trial that opened less than a day ago. */
export type TrialAwareCaller = (AllowedCaller & { newTrial: boolean }) | Exclude<RequestCaller, AllowedCaller>;

function busy(bucket: string, what: string, error: string): { ok: false; response: NextResponse } {
    console.error(`[${bucket}] ${what} unavailable: ${error}`);
    return {
        ok: false,
        response: NextResponse.json({ error: "Busy right now. Try again in a minute." }, { status: 503 }),
    };
}

/**
 * Authorize a route that spends platform money per call (paid AI APIs,
 * headless Chrome). The caller must be an active member of a store, and the
 * store's spend is capped per window.
 *
 * A signed-in user with no store is refused: anyone can create an account, so
 * "has a valid token" alone would let an outsider spend on the platform's keys.
 *
 * Unlike free routes, this fails CLOSED when the limiter is down: refusing a
 * paid call briefly is cheaper than an unbounded bill.
 */
export function requireMeteredCaller(request: Request, meter: Meter & { halfForNewTrialStores: true }): Promise<TrialAwareCaller>;
export function requireMeteredCaller(request: Request, meter: Meter): Promise<RequestCaller>;
export async function requireMeteredCaller(request: Request, meter: Meter): Promise<TrialAwareCaller | RequestCaller> {
    const caller = await requireRequestCaller(request, "member", { refuseWhileLocked: meter.refuseWhileLocked });
    if (!caller.ok) return caller;

    if (meter.permission) {
        const check = await callerHasPermission(request, caller, meter.permission, meter.bucket);
        if (!check.ok) return check;
    }

    let limit = meter.limit;
    let newTrial: boolean | undefined;
    if (meter.halfForNewTrialStores) {
        const store = await readNewTrialStore(caller.tenantId);
        if (!store.ok) return busy(meter.bucket, "store age check", store.error);
        newTrial = store.newTrial;
        if (newTrial) limit = Math.ceil(limit / 2);
    }

    if (meter.perUserLimit !== undefined) {
        const share = Math.min(meter.perUserLimit, limit);
        const own = await consumeRateLimit(`${meter.bucket}:${caller.tenantId}:${caller.userId}`, share, meter.windowSeconds);
        if (own.error) return busy(meter.bucket, "rate limiter", own.error);
        if (!own.allowed) {
            return {
                ok: false,
                response: NextResponse.json(
                    { error: `Too many requests. Try again in ${own.retryAfterSeconds}s.` },
                    { status: 429, headers: rateLimitHeaders(own, share) },
                ),
            };
        }
    }

    const result = await consumeRateLimit(
        `${meter.bucket}:${caller.tenantId}`,
        limit,
        meter.windowSeconds,
    );
    if (result.error) return busy(meter.bucket, "rate limiter", result.error);
    if (!result.allowed) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: `Too many requests. Try again in ${result.retryAfterSeconds}s.` },
                { status: 429, headers: rateLimitHeaders(result, limit) },
            ),
        };
    }
    return newTrial === undefined ? caller : { ...caller, newTrial };
}
