// apps/platform/hooks/use-notification-settings.ts
//
// Everything a person decides about their own notifications: which of the 5
// kinds reach their computer and their phone, when to stay quiet, and which
// individual orders to stop hearing about.
//
// The switches resolve through one SQL gate (`notify_device_on`), which both
// senders ask, and lib/notification-switches.ts mirrors its defaults, so the
// dialog and what actually rings cannot drift apart.

import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { diag } from "@/lib/diag";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/components/providers/language-provider";
import {
    NOTIFICATION_SWITCHES,
    resolveSwitches,
    type NotificationDevice,
    type NotificationSwitch,
    type SwitchPrefs,
    type SwitchRow,
} from "@/lib/notification-switches";

export interface QuietHours {
    enabled: boolean;
    /** Minutes from local midnight; start > end means the window wraps midnight. */
    start: number;
    end: number;
}

export const settingsKeys = {
    prefs: (u?: string, t?: string | null) => ["notification-prefs", u, t] as const,
    settings: (u?: string, t?: string | null) => ["notification-settings", u, t] as const,
};

const SWITCH_KEYS: readonly string[] = NOTIFICATION_SWITCHES;

export function useNotificationSettings() {
    const { user, tenantId } = useAuth();
    const { t } = useLanguage();
    const qc = useQueryClient();
    const held = useSideReadsHeld();
    const enabled = !!user?.id && !!tenantId && !held;

    const prefsKey = settingsKeys.prefs(user?.id, tenantId);
    const settingsKey = settingsKeys.settings(user?.id, tenantId);

    const { data: prefRows = [] } = useQuery({
        queryKey: prefsKey,
        enabled,
        staleTime: 60_000,
        queryFn: async (): Promise<SwitchRow[]> => {
            const { data, error } = await supabase
                .from("notification_prefs")
                .select("category,push,phone")
                .eq("user_id", user!.id)
                .eq("tenant_id", tenantId!)
                .in("category", [...SWITCH_KEYS]);
            if (error) throw error;
            return data ?? [];
        },
    });

    const { data: settings } = useQuery({
        queryKey: settingsKey,
        enabled,
        staleTime: 60_000,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("notification_settings")
                .select("quiet_hours_enabled,quiet_start,quiet_end")
                .eq("user_id", user!.id)
                .eq("tenant_id", tenantId!)
                .maybeSingle();
            if (error) throw error;
            return data;
        },
    });

    const prefs: SwitchPrefs = useMemo(() => resolveSwitches(prefRows), [prefRows]);

    const quietHours: QuietHours = {
        enabled: settings?.quiet_hours_enabled ?? false,
        start: settings?.quiet_start ?? 0,
        end: settings?.quiet_end ?? 480,
    };

    const fail = useCallback(
        (error: unknown) => {
            diag.warn(`[notifications] settings write failed: ${(error as Error).message}`);
            toast.error(t("notifications.settingsSaveFailed", "Couldn't save that setting"));
        },
        [t],
    );

    const setSwitch = useMutation({
        mutationFn: async (input: { key: NotificationSwitch; device: NotificationDevice; value: boolean }) => {
            if (!enabled) return;
            const current = prefs[input.key];
            const next = { ...current, [input.device]: input.value };
            const { error } = await supabase.from("notification_prefs").upsert(
                {
                    user_id: user!.id,
                    tenant_id: tenantId!,
                    category: input.key,
                    push: next.computer,
                    phone: next.phone,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: "user_id,tenant_id,category" },
            );
            if (error) throw error;
        },
        onMutate: async (input) => {
            await qc.cancelQueries({ queryKey: prefsKey });
            const previous = qc.getQueryData<SwitchRow[]>(prefsKey);
            const current = prefs[input.key];
            const next = { ...current, [input.device]: input.value };
            qc.setQueryData<SwitchRow[]>(prefsKey, (old) => [
                ...(old ?? []).filter((r) => r.category !== input.key),
                { category: input.key, push: next.computer, phone: next.phone },
            ]);
            return { previous };
        },
        onError: (error, _input, ctx) => {
            if (ctx?.previous) qc.setQueryData(prefsKey, ctx.previous);
            fail(error);
        },
        onSettled: () => void qc.invalidateQueries({ queryKey: prefsKey }),
    });

    const saveSettings = useMutation({
        mutationFn: async (patch: Partial<{
            quiet_hours_enabled: boolean;
            quiet_start: number;
            quiet_end: number;
        }>) => {
            if (!enabled) return;
            const { error } = await supabase.from("notification_settings").upsert(
                {
                    user_id: user!.id,
                    tenant_id: tenantId!,
                    quiet_hours_enabled: quietHours.enabled,
                    quiet_start: quietHours.start,
                    quiet_end: quietHours.end,
                    // The senders read quiet hours in this zone; the browser knows it.
                    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                    ...patch,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: "user_id,tenant_id" },
            );
            if (error) throw error;
        },
        onError: fail,
        onSettled: () => void qc.invalidateQueries({ queryKey: settingsKey }),
    });

    return {
        prefs,
        quietHours,
        ready: enabled,
        busy: setSwitch.isPending || saveSettings.isPending,
        setSwitch: (key: NotificationSwitch, device: NotificationDevice, value: boolean) =>
            setSwitch.mutate({ key, device, value }),
        setQuietHours: (patch: Partial<QuietHours>) =>
            saveSettings.mutate({
                ...(patch.enabled !== undefined ? { quiet_hours_enabled: patch.enabled } : {}),
                ...(patch.start !== undefined ? { quiet_start: patch.start } : {}),
                ...(patch.end !== undefined ? { quiet_end: patch.end } : {}),
            }),
    };
}

/**
 * Mute one order (or conversation) without muting its whole category. Existing
 * feed entries stay — muting silences what comes NEXT, it is not a delete.
 */
export function useNotificationMute() {
    const { user, tenantId } = useAuth();
    const { t } = useLanguage();
    const qc = useQueryClient();

    const mute = useMutation({
        mutationFn: async (input: { entityType: string; entityId: string }) => {
            if (!user?.id || !tenantId) return;
            const { error } = await supabase.from("notification_mutes").upsert(
                {
                    user_id: user.id,
                    tenant_id: tenantId,
                    entity_type: input.entityType,
                    entity_id: input.entityId,
                },
                { onConflict: "user_id,entity_type,entity_id" },
            );
            if (error) throw error;
        },
        onError: (error) => {
            diag.warn(`[notifications] mute failed: ${(error as Error).message}`);
            toast.error(t("notifications.muteFailed", "Couldn't mute that"));
        },
        onSuccess: () => {
            toast.success(t("notifications.muted", "Muted — you won't get further updates"));
            void qc.invalidateQueries({ queryKey: ["notifications"] });
        },
    });

    return { mute: (entityType: string, entityId: string) => mute.mutate({ entityType, entityId }) };
}
