import { createHash, randomBytes } from "node:crypto";

/**
 * The single-use token of an admin's "link Google" link (Flow A:
 * /api/team/link-google/start makes it, /link-google/claim spends it). The
 * link carries the token; account_link_tokens keeps only its sha256
 * (token_hash, migration 20261130031219), so a read of the table never
 * yields a link that signs someone in as the employee.
 */

export function hashAccountLinkToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

export function newAccountLinkToken(): { token: string; hash: string } {
    const token = randomBytes(32).toString("base64url");
    return { token, hash: hashAccountLinkToken(token) };
}
