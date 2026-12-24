import { z } from "zod";
import { BootSessionSchema } from "@/lib/boot/schema";
import type { UserRole } from "@/lib/permissions";
import type { UserProfile } from "@/types/auth";

/**
 * Who the user was in their shop the last time the server said so, kept on the
 * device so the app opens on its last known data when that read gets no
 * answer. It only decides which screens show: the database still checks every
 * read and write. Signing out deletes it (DEVICE_KEY_PREFIXES, auth-provider).
 */

export const KNOWN_ACCESS_PREFIX = "known-access:";
/** Longer than a weekend without internet, short enough that an old role does not linger. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

const KnownAccessSchema = z.object({
    at: z.number(),
    profile: BootSessionSchema.shape.profile.unwrap(),
    tenantId: z.string(),
    role: BootSessionSchema.shape.role.unwrap(),
    permissions: z.array(z.string()),
});
export interface KnownAccess {
    /** When the server last said so (ms). */
    at: number;
    profile: UserProfile;
    tenantId: string;
    role: UserRole;
    permissions: string[];
}

export function rememberAccess(userId: string, access: Omit<KnownAccess, "at">, storage: Storage, now: number): void {
    storage.setItem(KNOWN_ACCESS_PREFIX + userId, JSON.stringify({ ...access, at: now } satisfies KnownAccess));
}

export function forgetAccess(userId: string, storage: Storage): void {
    storage.removeItem(KNOWN_ACCESS_PREFIX + userId);
}

/** The remembered access of `userId`, or null when there is none, it is too old or this code no longer reads it. */
export function recallAccess(userId: string, storage: Storage, now: number): KnownAccess | null {
    const raw = storage.getItem(KNOWN_ACCESS_PREFIX + userId);
    if (!raw) return null;
    let value: unknown;
    try {
        value = JSON.parse(raw);
    } catch {
        // Written by something else: the same as nothing remembered.
        return null;
    }
    const parsed = KnownAccessSchema.safeParse(value);
    if (!parsed.success || now - parsed.data.at > KEEP_MS || parsed.data.profile.id !== userId) return null;
    return parsed.data;
}
