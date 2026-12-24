import { createBatchedAsk } from "@/lib/batch-asks";
import { supabase } from "@/lib/supabase";
import { shieldNetworkSchema, type ShieldNetwork } from "./types";

/**
 * Batches Shield lookups: every card on screen asks for its own phone, and the
 * asks made close together go to `shield_lookup` as one call (at most 200
 * phones, the function's own limit). The server decides what each store may
 * see; this file only groups the requests.
 */

const MAX_PER_CALL = 200;

export function normalizeShieldPhone(raw: string | null | undefined): string | null {
    const d = (raw ?? "").replace(/\D/g, "").replace(/^00964|^964/, "").replace(/^0/, "");
    return /^7\d{9}$/.test(d) ? d : null;
}

const load = createBatchedAsk<ShieldNetwork | null>({
    max: MAX_PER_CALL,
    missing: null,
    load: async (phones) => {
        const { data, error } = await supabase.rpc("shield_lookup", { p_phones: phones });
        if (error) throw error;
        return new Map(shieldNetworkSchema.array().parse(data ?? []).map((r) => [r.phone, r]));
    },
});

/** Shield's record for one normalized phone, batched with its neighbours. */
export function loadShield(phone: string): Promise<ShieldNetwork | null> {
    // The function reads the shop from the sign-in, so there is no scope to keep apart here.
    return load(phone, "");
}
