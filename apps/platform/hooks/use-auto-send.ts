"use client";

import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { authedFetch } from "@/lib/authed-fetch";
import { parseAutoSendSettings, type AutoSendPatch, type AutoSendSettings } from "@/lib/auto-send-settings";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";

/**
 * The shop's automatic WhatsApp settings, one cache entry shared by the orders
 * panel, the toolbar button, the setup guide and the Settings reminder form, so
 * a change in one shows in the others at once.
 */
const KEY = ["settings", "auto-send"] as const;

async function fetchAutoSend(): Promise<AutoSendSettings> {
    const res = await authedFetch("/api/settings/auto-send");
    if (!res.ok) throw new Error(`auto-send GET failed: ${res.status}`);
    return parseAutoSendSettings(await res.json());
}

async function putAutoSend(patch: AutoSendPatch): Promise<AutoSendSettings> {
    const res = await authedFetch("/api/settings/auto-send", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error(`auto-send PUT failed: ${res.status}`);
    return parseAutoSendSettings(await res.json());
}

export function useAutoSendSettings() {
    const qc = useQueryClient();
    const { t } = useLanguage();
    const { session, tenantId } = useAuth();
    const accessToken = session?.access_token ?? "";
    const held = useSideReadsHeld();
    const query = useQuery({
        queryKey: KEY,
        queryFn: fetchAutoSend,
        enabled: accessToken !== "" && !held,
        staleTime: 60_000,
    });
    const mutation = useMutation({
        mutationFn: putAutoSend,
        // One save at a time: the server merges each change into what is
        // stored, so two quick clicks sent together could each miss the other.
        scope: { id: "auto-send-settings" },
        // The switch moves on the click; a refused save puts it back.
        onMutate: async (patch) => {
            await qc.cancelQueries({ queryKey: KEY });
            const previous = qc.getQueryData<AutoSendSettings>(KEY);
            if (previous) qc.setQueryData<AutoSendSettings>(KEY, { ...previous, ...patch });
            return { previous };
        },
        onError: (_error, _patch, context) => {
            if (context?.previous) qc.setQueryData(KEY, context.previous);
        },
        onSuccess: (saved) => qc.setQueryData(KEY, saved),
        // The order cards read the same row through the shop's settings list.
        onSettled: () => qc.invalidateQueries({ queryKey: ["app-settings", tenantId] }),
    });
    // Automatic WhatsApp is a Team tool (plan switch whatsapp.auto). On Start
    // the bot shows off whatever was stored (the server sends nothing), and
    // switching it on opens the upgrade panel instead of saving.
    const plan = usePlanFeature("whatsapp.auto");
    const showUpgrade = useUpgradeStore((s) => s.show);
    const settings = useMemo(
        () => (query.data && !plan.allowed ? { ...query.data, enabled: false } : query.data),
        [query.data, plan.allowed],
    );
    return {
        /** Undefined until read (or when the read failed). */
        settings,
        /** The shop's plan has no automatic WhatsApp. */
        planLocked: !plan.allowed,
        isLoading: query.isLoading,
        isError: query.isError,
        refetch: query.refetch,
        isSaving: mutation.isPending,
        /** Change some fields; the rest stay as they are. A refused save says so in a toast. */
        patch: (change: AutoSendPatch) => {
            if (change.enabled === true && !plan.allowed) {
                showUpgrade("whatsapp.auto");
                return;
            }
            mutation.mutate(change, { onError: () => toast({ variant: "error", title: t("orders.autoSend.toggleFailed") }) });
        },
        /** The same, for a form that reports its own failure. */
        patchAsync: mutation.mutateAsync,
    };
}

/** The main switch alone, for the setup guide, Settings and the phone bar. */
export function useAutoSend() {
    const { settings, isLoading, isSaving, patch } = useAutoSendSettings();
    return {
        enabled: settings?.enabled ?? false,
        isLoading,
        isToggling: isSaving,
        // Unknown state (the read failed): don't guess, or a click on a toggle
        // shown OFF would switch a running auto-send off.
        toggle: () => {
            if (settings) patch({ enabled: !settings.enabled });
        },
    };
}
