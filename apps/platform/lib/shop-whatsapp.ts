import { firstPlausiblePhone } from "@scheniders/shared";
import { supabase } from "@/lib/supabase";
import { announceDraftFieldsSaved } from "@/lib/store-draft";

// =====================================================================
// The shop's WhatsApp number, kept in two places
// =====================================================================
// Every WhatsApp button in the store reads the live store config first
// (store_config_v2.commerce.whatsapp_number: sign-up and the store editor
// write it), then the account's store_config.contact.whatsapp_number, which
// Settings writes (resolveTenantWhatsapp, packages/sections). A number saved
// in one place only never reaches the shoppers of a shop that has both, so
// Settings shows the number the store uses and saves it to both.
// =====================================================================

/** The number the store's buttons open: the live store's, else the account's. "" when neither has one. */
export function shownShopWhatsapp(storeNumber: string | null | undefined, accountNumber: string | null | undefined): string {
    return firstPlausiblePhone(storeNumber, accountNumber) ?? (accountNumber?.trim() || storeNumber?.trim() || "");
}

/** Whether each of the shop's configs is there, and holds the `commerce` part the number lives in. */
interface ConfigParts {
    live_version: string | null;
    live_commerce: string | null;
    draft_version: string | null;
    draft_commerce: string | null;
}

/**
 * Puts the number in the live store config and, when the shop has one, in
 * the editor's draft (never a new draft): a later publish of that draft
 * would otherwise bring the old number back. An empty number is saved empty,
 * so the store falls back to the account's phone.
 */
export async function saveStoreWhatsapp(tenantId: string, number: string): Promise<void> {
    // Read now, not when the page opened: the editor may have made a draft since.
    const { data, error } = await supabase
        .from("tenants")
        .select(
            "live_version:store_config_v2->>schema_version, live_commerce:store_config_v2->>commerce, draft_version:store_config_v2_draft->>schema_version, draft_commerce:store_config_v2_draft->>commerce",
        )
        .eq("id", tenantId)
        .single();
    if (error) throw error;
    const parts = data as ConfigParts;

    for (const config of [
        { draft: false, there: parts.live_version === "2", commerce: parts.live_commerce !== null },
        { draft: true, there: parts.draft_version === "2", commerce: parts.draft_commerce !== null },
    ]) {
        if (!config.there) continue;
        const { error: patchError } = await supabase.rpc("apply_store_config_v2_patch", {
            p_tenant_id: tenantId,
            p_is_draft: config.draft,
            // A path whose parent is missing would save nothing (jsonb_set).
            p_path: config.commerce ? ["commerce", "whatsapp_number"] : ["commerce"],
            p_value: config.commerce ? number : { whatsapp_number: number },
        });
        if (patchError) throw patchError;
    }
    // An open store editor holds the old number, and its next save would write it back.
    announceDraftFieldsSaved(tenantId, [{ path: ["commerce", "whatsapp_number"], value: number }]);
}
