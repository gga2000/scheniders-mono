import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { reportOrderError } from "@/lib/order-telemetry";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

/**
 * How many team invites and logins one shop makes in an hour. The largest plan
 * has eight people; every email leaves from Fermi's own address, so a shop
 * that floods strangers hurts the mail of every other shop.
 */
export const TEAM_ADDS_PER_SHOP_PER_HOUR = 30;
/** How many of them one person is sent in a day, from every shop together. */
export const TEAM_ADDS_PER_PERSON_PER_DAY = 10;

/** Counts one invite or login; the refusal to answer with, or null to go on. */
export async function teamAddRefusal(tenantId: string, contact: string): Promise<NextResponse | null> {
    // Hashed, so the limiter table holds no one's email or number.
    const person = createHash("sha256").update(contact.trim().toLowerCase()).digest("hex").slice(0, 32);
    const checks = [
        { key: `team-add-shop:${tenantId}`, limit: TEAM_ADDS_PER_SHOP_PER_HOUR, seconds: 60 * 60 },
        { key: `team-add-person:${person}`, limit: TEAM_ADDS_PER_PERSON_PER_DAY, seconds: 24 * 60 * 60 },
    ];
    for (const { key, limit, seconds } of checks) {
        const result = await consumeRateLimit(key, limit, seconds);
        if (result.error) reportOrderError(new Error(`Rate limiter unavailable: ${result.error}`), { operation: "team-add-rate-limit" });
        if (!result.allowed) {
            return NextResponse.json(
                { error: "دعوات هواي بوقت قصير. جرّب بعدين.", code: "too_many" },
                { status: 429, headers: rateLimitHeaders(result, limit) },
            );
        }
    }
    return null;
}
