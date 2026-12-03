// apps/platform/lib/app-devices-server.ts
//
// Server side of linking a Fermi Android app install to a person
// (lib/android-app.ts has the shapes). The phone's secret never leaves the
// request: only its SHA-256 is stored and compared.

import { createHash, timingSafeEqual } from "node:crypto";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

export const hashDeviceSecret = (secret: string): string =>
    createHash("sha256").update(secret, "utf8").digest("hex");

/** Constant-time comparison of a presented secret against the stored hash. */
export function deviceSecretMatches(secret: string, storedHash: string): boolean {
    const presented = Buffer.from(hashDeviceSecret(secret), "hex");
    const stored = Buffer.from(storedHash, "hex");
    return presented.length === stored.length && timingSafeEqual(presented, stored);
}

/**
 * A push token belongs to one install. When it shows up on another row (the
 * same phone re-linked under a new install id), that row stops using it, so
 * the phone never rings twice or for the previous owner.
 */
export async function releaseTokenFromOtherDevices(fcmToken: string, deviceId: string): Promise<void> {
    const { error } = await createSupabaseServiceClient()
        .from("app_devices")
        .update({ fcm_token: null })
        .eq("fcm_token", fcmToken)
        .neq("id", deviceId);
    if (error) throw new Error(`app_devices token release failed: ${error.message}`);
}
