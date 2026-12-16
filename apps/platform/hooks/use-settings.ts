"use client";

import { useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { parseAutoSendSettings, type AutoSendSettings } from "@/lib/auto-send-settings";

export interface AppSetting {
    key: string;
    value: unknown;
    description?: string;
    updated_at?: string;
    updated_by?: string;
    tenant_id?: string;
}

// Default settings fallback. Only keys something in the app reads live here:
// the Settings page used to save store_profile, delivery_fees, inventory_rules,
// auto_archive, quick_actions and notification_settings, but no page, label or
// checkout ever read them, so they were removed with the page rebuild.
const DEFAULT_SETTINGS: Record<string, unknown> = {
    print_settings: { fragile_warning: false, no_open_warning: false },
};

// Stored as free JSON per tenant: a field of the wrong type reads as unset, and
// fields a form does not know are kept so saving it does not drop them.
const flag = z.boolean().optional().catch(undefined);
const text = z.string().optional().catch(undefined);
type Loose<T> = T & { [field: string]: unknown };
interface SettingValues {
    /** Read by the label (hooks/use-label-brand.ts); edited in Settings > Label. */
    print_settings: Loose<{
        fragile_warning?: boolean;
        no_open_warning?: boolean;
        no_open_text?: string;
        no_open_subtext?: string;
        customer_note?: string;
        shop_logo?: boolean;
        /** Tape warnings in the order picked (LABEL_WARNING_KEYS); unset = the old fragile switch decides. */
        label_warnings?: string[];
        own_warning?: string;
        /** Which rule the box prints (LABEL_RULE_KINDS); unset = "do not open". */
        no_open_kind?: string;
        /** The shop's line beside the products; unset = on. */
        shop_line?: boolean;
        /** Its support number in that line; unset = on. */
        shop_phone?: boolean;
        /** The number printed; empty = the store's WhatsApp number. */
        shop_phone_number?: string;
        /** A packing slip after the labels of orders with three pieces or more; unset = on. */
        packing_slip?: boolean;
    }>;
    /** Written by /api/settings/staff-alert (lib/staff-alerts.ts); read here for the Settings overview. */
    staff_alert_numbers: Loose<{ enabled?: boolean; numbers?: unknown[] }>;
    /** Who delivers the shop's orders (hooks/use-dispatch-courier.ts); set on the guide's courier stop and the ship dialog. */
    dispatch: Loose<{ courier?: "prime" | "other" }>;
    /**
     * The shop's automatic WhatsApp (lib/whatsapp-dispatcher, cron/auto-follow-up),
     * read with its defaults; the order card's WhatsApp strip says from it when
     * the next message goes. Edited in the orders panel (hooks/use-auto-send).
     */
    whatsapp_auto_send: AutoSendSettings;
}
const SETTING_SCHEMAS: { [K in keyof SettingValues]: z.ZodType<SettingValues[K]> } = {
    print_settings: z
        .looseObject({
            fragile_warning: flag,
            no_open_warning: flag,
            no_open_text: text,
            no_open_subtext: text,
            customer_note: text,
            shop_logo: flag,
            label_warnings: z.array(z.string()).optional().catch(undefined),
            own_warning: text,
            no_open_kind: text,
            shop_line: flag,
            shop_phone: flag,
            shop_phone_number: text,
            packing_slip: flag,
        })
        .catch({}),
    staff_alert_numbers: z.looseObject({ enabled: flag, numbers: z.array(z.unknown()).optional().catch(undefined) }).catch({}),
    dispatch: z.looseObject({ courier: z.enum(["prime", "other"]).optional().catch(undefined) }).catch({}),
    whatsapp_auto_send: z.unknown().transform(parseAutoSendSettings),
};
export type SettingValue<K extends keyof SettingValues> = SettingValues[K];

/** One setting, typed; an unreadable stored value reads as empty. */
export function readSetting<K extends keyof SettingValues>(settings: Record<string, unknown>, key: K): SettingValue<K> {
    return SETTING_SCHEMAS[key].parse(settings[key]);
}

export function useSettings() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();

    const queryKey = ["app-settings", tenantId];

    const { data: settings = DEFAULT_SETTINGS, isLoading: loading, isSuccess: loaded, error, refetch } = useQuery({
        queryKey,
        queryFn: async () => {
            // RLS returns every shop the user belongs to (and a look-only
            // support view's shop too), so keep to the open shop: otherwise the
            // last shop's row wins for each key.
            const { data, error: fetchError } = await supabase
                .from("app_settings")
                .select("*")
                .eq("tenant_id", tenantId);

            if (fetchError) throw fetchError;

            const settingsMap: Record<string, unknown> = { ...DEFAULT_SETTINGS };
            if (data) {
                data.forEach((row: AppSetting) => {
                    settingsMap[row.key] = row.value;
                });
            }
            return settingsMap;
        },
        enabled: !!tenantId,
        staleTime: 1000 * 60 * 60,
    });

    const updateMutation = useMutation({
        mutationFn: async ({ key, newValue }: { key: string; newValue: unknown }) => {
            if (!tenantId) throw new Error("No tenant context");
            const { error: updateError } = await supabase
                .from("app_settings")
                .upsert({
                    key,
                    value: newValue,
                    tenant_id: tenantId,
                    updated_at: new Date().toISOString()
                });

            if (updateError) throw updateError;
            return { key, newValue };
        },
        onMutate: async ({ key, newValue }) => {
            await queryClient.cancelQueries({ queryKey });
            const previousSettings = queryClient.getQueryData<Record<string, unknown>>(queryKey);

            queryClient.setQueryData<Record<string, unknown>>(queryKey, (old) => ({
                ...(old || DEFAULT_SETTINGS),
                [key]: newValue,
            }));

            return { previousSettings };
        },
        onError: (_err, _vars, context) => {
            if (context?.previousSettings) {
                queryClient.setQueryData(queryKey, context.previousSettings);
            }
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey });
        }
    });

    const updateSetting = useCallback(async (key: string, newValue: unknown) => {
        try {
            await updateMutation.mutateAsync({ key, newValue });
            return { success: true };
        } catch (err) {
            console.error(`Error updating setting ${key}:`, err);
            return {
                success: false,
                error: err instanceof Error ? err.message : "Failed to update setting"
            };
        }
    }, [updateMutation]);

    const get = useCallback((key: string) => {
        return (settings as Record<string, unknown>)[key] || DEFAULT_SETTINGS[key];
    }, [settings]);

    return {
        settings,
        loading,
        /** True once the shop's saved rows are in (until then `settings` holds only the defaults). */
        loaded,
        error: error ? (error instanceof Error ? error.message : "Failed to fetch") : null,
        updateSetting,
        get,
        refresh: refetch
    };
}
