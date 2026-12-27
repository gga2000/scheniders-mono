"use client";

import { shopIdentityFromRow } from "@scheniders/shared";
import { useBillingLock } from "@/hooks/use-billing-lock";
import { readSetting, useSettings } from "@/hooks/use-settings";
import { useTenant, useTenantRow } from "@/hooks/use-tenant";
import type { TenantRow } from "@/lib/frame-reads";
import { settingsAttention, type SettingsAttentionItem } from "@/lib/settings-attention";
import { shownShopWhatsapp } from "@/lib/shop-whatsapp";

export interface StoreSnapshot {
    /** The shop's name as the storefront and WhatsApp chats show it. */
    name: string;
    city: string | null;
    logoUrl: string | null;
    /** "" when the shop has no storefront WhatsApp number. */
    whatsappNumber: string;
}

/** Those few fields of the tenant row. */
export function snapshotOf(row: TenantRow | null): StoreSnapshot {
    // The name and logo the live store shows, else the account's (packages/shared shop-identity).
    const identity = shopIdentityFromRow(row);
    return {
        name: identity.name,
        city: row?.city?.trim() || null,
        logoUrl: identity.logoUrl,
        whatsappNumber: shownShopWhatsapp(row?.store_whatsapp, row?.whatsapp),
    };
}

/**
 * The few shop fields the Settings overview, the gear badge and the previews
 * show, from the shared tenant row: saving Store info refreshes it.
 */
export function useStoreSnapshot(enabled = true) {
    return useTenantRow(snapshotOf, enabled);
}

/** The Settings items that need the shop now (see lib/settings-attention.ts). */
export function useSettingsAttention(enabled = true): SettingsAttentionItem[] {
    const { data: tenant } = useTenant();
    const { data: lock } = useBillingLock(enabled);
    const { settings, loaded: settingsLoaded } = useSettings();
    const { data: snapshot } = useStoreSnapshot(enabled);

    if (!enabled) return [];
    const staffAlerts = settingsLoaded ? readSetting(settings, "staff_alert_numbers") : null;
    return settingsAttention({
        tenant: tenant ? { status: tenant.status, plan: tenant.plan ?? null } : null,
        lock: lock ?? null,
        staffAlertNumbers: staffAlerts ? (staffAlerts.numbers?.length ?? 0) : null,
        whatsappNumber: snapshot ? snapshot.whatsappNumber : null,
    });
}
