import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { PrimeConfig, PrimeSessionStore } from "@/lib/prime/client";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * The Prime token every server instance shares, in prime_system_session (RLS
 * on, no policies: service role only). See PrimeSessionStore for why.
 */

/** The row's key: a hash of the Prime host and system code, so the code itself is not stored. */
export function primeAccountKey(config: Pick<PrimeConfig, "baseUrl" | "systemCode">): string {
    return createHash("sha256").update(`${config.baseUrl}|${config.systemCode}`).digest("hex");
}

const savedSchema = z.object({ access_token: z.string().min(20) }).nullable();

export function primeSessionStore(config: PrimeConfig, db?: SupabaseClient): PrimeSessionStore {
    const accountKey = primeAccountKey(config);
    let client = db;
    const supabase = () => (client ??= createSupabaseServiceClient());
    return {
        async read() {
            const { data, error } = await supabase()
                .from("prime_system_session")
                .select("access_token")
                .eq("account_key", accountKey)
                .maybeSingle();
            if (error) throw new Error(`Prime session read failed: ${error.message}`);
            return savedSchema.parse(data)?.access_token ?? null;
        },
        async save(token, expiresAt) {
            const { error } = await supabase().rpc("save_prime_system_session", {
                _account_key: accountKey,
                _access_token: token,
                _expires_at: expiresAt.toISOString(),
            });
            if (error) throw new Error(`Prime session save failed: ${error.message}`);
        },
    };
}
