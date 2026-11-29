import type { QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { authedFetch } from "@/lib/authed-fetch";
import { announceDraftFieldsSaved, type SavedDraftField } from "@/lib/store-draft";

// =====================================================================
// Saving the shop's name and logo, from anywhere in the app
// =====================================================================
// Settings › Store info and the setup guide's shop card save through here,
// to PATCH /api/tenant/identity (set_shop_identity): the live store, the
// draft when there is one, and the tenant row change together. The store
// editor's identity field is a draft edit like the rest of the editor;
// publishing it updates the same columns (publish_store_config_v2).
// =====================================================================

/** What a save changes. A field left out stays as it is; `logoUrl: null` removes the logo. */
export interface ShopIdentityChange {
    name?: string;
    logoUrl?: string | null;
}

/** What the server saved, as it saved it, and where it landed. */
export interface SavedShopIdentity {
    /** The saved name; absent when the name was left as it was. */
    name?: string;
    /** The saved logo (null: removed); absent when the logo was left as it was. */
    logoUrl?: string | null;
    /** It reached the live store. False only for a shop whose one config is an unpublished draft. */
    live: boolean;
    /** The shop had a draft, and it holds the same name and logo now. */
    draft: boolean;
}

/** Why a save was refused. `name_too_long`: longer than SHOP_NAME_MAX (packages/shared). */
export type ShopIdentityRefusal = "no_store_config" | "name_too_long" | "invalid" | "locked" | "paused" | "forbidden" | "failed";

export class ShopIdentitySaveError extends Error {
    constructor(
        readonly reason: ShopIdentityRefusal,
        readonly status: number,
    ) {
        super(`shop identity not saved: ${reason} (${status})`);
        this.name = "ShopIdentitySaveError";
    }
}

const replySchema = z.union([
    z.object({
        success: z.literal(true),
        data: z.object({
            name: z.string().nullable(),
            set_logo: z.boolean(),
            logo_url: z.string().nullable(),
            live: z.boolean(),
            draft: z.boolean(),
        }),
    }),
    z.object({ success: z.literal(false), code: z.string().optional(), reason: z.string().optional() }),
]);

function refusalFor(status: number, code: string | undefined, reason: string | undefined): ShopIdentityRefusal {
    if (code === "no_store_config") return "no_store_config";
    if (reason === "name_too_long") return "name_too_long";
    if (status === 400 || status === 422) return "invalid";
    if (status === 402) return "locked";
    if (status === 423) return "paused";
    if (status === 401 || status === 403) return "forbidden";
    return "failed";
}

/** Every query that shows what a save changed (the name, the logo or both), to read again. */
export function shopIdentityQueryKeys(tenantId: string, saved: SavedShopIdentity): readonly (readonly unknown[])[] {
    const keys: (readonly unknown[])[] = [
        // Settings (business settings, the overview snapshot, labels) and useTenant.
        ["tenant", tenantId],
        // The Store page.
        ["tenant-store", tenantId],
        // The chat workspace channel, the till's customer screen, WhatsApp bulk sends.
        ["chat", "tenant-brand", tenantId],
    ];
    if (saved.name !== undefined) {
        // Name only: "Signed in to …" on the auth pages, the till receipt header.
        keys.push(["auth-store-name", tenantId], ["till", "store", tenantId]);
    }
    return keys;
}

/**
 * The store config fields a save wrote, as an open store editor takes them
 * in (lib/store-draft). A removed logo is `undefined`, the editor's own
 * "no logo" (its reset sets it so, and the saved config has no key).
 */
export function shopIdentityDraftFields(saved: SavedShopIdentity): SavedDraftField[] {
    const fields: SavedDraftField[] = [];
    if (saved.name !== undefined) fields.push({ path: ["brand_kit", "identity", "name"], value: saved.name });
    if (saved.logoUrl !== undefined) fields.push({ path: ["brand_kit", "identity", "logo_url"], value: saved.logoUrl ?? undefined });
    return fields;
}

/**
 * The one step after every successful identity save, whichever screen saved
 * (Settings › Store info, the setup guide's shop card).
 *
 * First, every store editor open in this browser is told what was saved. It
 * holds the old name and logo in memory, and its next autosave would write
 * them back into the draft, and a publish would then take them live and back
 * onto the tenant row (publish_store_config_v2). Told, it takes them into its
 * copy, its undo history and its save baseline (useStoreBuilderV2
 * adoptSavedFields). That holds whether or not the shop had a draft: an
 * editor with no draft yet still holds the old live copy. Then every screen
 * that shows the saved name or logo reads it again.
 */
export async function shopIdentitySaved(queryClient: QueryClient, tenantId: string, saved: SavedShopIdentity): Promise<void> {
    announceDraftFieldsSaved(tenantId, shopIdentityDraftFields(saved));
    await Promise.all(shopIdentityQueryKeys(tenantId, saved).map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

/** Saves the shop's name and/or logo; throws ShopIdentitySaveError when the server refuses. */
export async function saveShopIdentity(queryClient: QueryClient, tenantId: string, change: ShopIdentityChange): Promise<SavedShopIdentity> {
    const body: { name?: string; logo_url?: string | null } = {};
    if (change.name !== undefined) body.name = change.name;
    if (change.logoUrl !== undefined) body.logo_url = change.logoUrl;

    const res = await authedFetch("/api/tenant/identity", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    const reply = replySchema.safeParse(await res.json().catch(() => null));
    if (!res.ok || !reply.success || !reply.data.success) {
        const refusal = reply.success && !reply.data.success ? reply.data : undefined;
        throw new ShopIdentitySaveError(refusalFor(res.status, refusal?.code, refusal?.reason), res.status);
    }

    const { data } = reply.data;
    const saved: SavedShopIdentity = {
        ...(data.name !== null ? { name: data.name } : {}),
        ...(data.set_logo ? { logoUrl: data.logo_url } : {}),
        live: data.live,
        draft: data.draft,
    };
    await shopIdentitySaved(queryClient, tenantId, saved);
    return saved;
}
