import { parseCookieHeader, stringFromBase64URL } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { z } from "zod";

/**
 * The sign-in kept in this browser's cookies, read without asking the server.
 *
 * When the access token has expired and the line is down, supabase-js cannot
 * renew it and reports "no session", the same as signed out. The cookie tells
 * the two apart: supabase-js deletes it on a real sign-out or a refused token,
 * and keeps it when the renewal only got no answer.
 */

const AUTH_COOKIE = /^sb-.+-auth-token(?:\.(\d+))?$/;
const BASE64_PREFIX = "base64-";

const StoredSessionSchema = z.object({
    user: z.custom<User>((value) => z.looseObject({ id: z.string().min(1) }).safeParse(value).success),
});

/** Who this browser is signed in as, or null when it holds no sign-in. */
export function readStoredUser(cookieHeader: string): User | null {
    const chunks = parseCookieHeader(cookieHeader)
        .flatMap(({ name, value }) => {
            const match = AUTH_COOKIE.exec(name);
            return match ? [{ order: Number(match[1] ?? 0), value: value ?? "" }] : [];
        })
        .sort((a, b) => a.order - b.order);
    const raw = chunks.map((chunk) => chunk.value).join("");
    if (!raw) return null;
    let stored: unknown;
    try {
        stored = JSON.parse(raw.startsWith(BASE64_PREFIX) ? stringFromBase64URL(raw.slice(BASE64_PREFIX.length)) : raw);
    } catch {
        // A half-written cookie is no sign-in we can name; supabase-js treats it the same way.
        return null;
    }
    const parsed = StoredSessionSchema.safeParse(stored);
    return parsed.success ? parsed.data.user : null;
}
