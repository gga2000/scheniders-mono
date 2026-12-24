import { createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import { consumeRateLimit } from "@/lib/rate-limit";
import { helperChangeSchema, type HelperChange } from "@/lib/helper/protocol";

/**
 * The change on a helper's card. The model never writes anything: it can only
 * ask for a card, and the card carries this signed token. Tapping the card
 * brings the token back, so what runs is exactly what the person saw, for the
 * person and shop it was made for, once, within ten minutes. Same method as
 * lib/mcp/price-confirm.ts, except the token carries the change itself.
 */
export const PROPOSAL_TTL_SECONDS = 10 * 60;

const KEY_PURPOSE = "scheniders/platform/helper-proposal/v1";

const payloadSchema = z.object({
    tenantId: z.string(),
    userId: z.string(),
    /** Unix seconds. */
    expiresAt: z.number(),
    nonce: z.string().min(16),
    change: helperChangeSchema,
});
type Payload = z.infer<typeof payloadSchema>;

type Owner = { tenantId: string; userId: string };

function sign(body: string): Buffer {
    const root = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!root) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
    const key = Buffer.from(hkdfSync("sha256", root, Buffer.alloc(0), KEY_PURPOSE, 32));
    return createHmac("sha256", key).update(body).digest();
}

export function issueProposal(owner: Owner, change: HelperChange, now: number = Date.now()): { token: string; expiresAt: number } {
    const expiresAt = Math.floor(now / 1000) + PROPOSAL_TTL_SECONDS;
    const payload: Payload = {
        tenantId: owner.tenantId,
        userId: owner.userId,
        expiresAt,
        nonce: randomBytes(12).toString("base64url"),
        change,
    };
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    return { token: `${body}.${sign(body).toString("base64url")}`, expiresAt };
}

export type OpenedProposal = { ok: true; change: HelperChange; nonce: string } | { ok: false; error: "expired" | "failed" };

/** Reads a token back; refuses one that was altered, is another person's or shop's, or is too old. */
export function openProposal(token: string, owner: Owner, now: number = Date.now()): OpenedProposal {
    const [body, sent, ...rest] = token.split(".");
    if (!body || !sent || rest.length > 0) return { ok: false, error: "failed" };
    const expected = sign(body);
    const given = Buffer.from(sent, "base64url");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, error: "failed" };

    // Ours, but drawn by an older version of the app: ask again.
    const parsed = payloadSchema.safeParse(JSON.parse(Buffer.from(body, "base64url").toString("utf8")));
    if (!parsed.success) return { ok: false, error: "expired" };
    const payload = parsed.data;
    if (payload.tenantId !== owner.tenantId || payload.userId !== owner.userId) return { ok: false, error: "failed" };
    if (payload.expiresAt <= Math.floor(now / 1000)) return { ok: false, error: "expired" };
    return { ok: true, change: payload.change, nonce: payload.nonce };
}

/** Spends the token. A use that cannot be recorded counts as a refusal. */
export async function spendProposal(nonce: string): Promise<{ ok: true } | { ok: false; error: "used" | "failed" }> {
    const use = await consumeRateLimit(`helper-proposal:${nonce}`, 1, PROPOSAL_TTL_SECONDS);
    if (use.error) {
        console.error(`[helper] could not record a card's use: ${use.error}`);
        return { ok: false, error: "failed" };
    }
    return use.allowed ? { ok: true } : { ok: false, error: "used" };
}
