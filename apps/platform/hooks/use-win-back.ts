"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";

const personSchema = z.object({
    phone: z.string(),
    name: z.string().nullable(),
    governorate: z.string().nullable(),
    /** Delivered orders so far. */
    orders: z.number(),
    bought_at: z.string(),
    /** What they took last, as written on the order. */
    item_name: z.string().nullable(),
    /** The same product, only while the shop can still sell it. */
    product: z.object({ name: z.string(), image_url: z.string().nullable() }).nullable(),
    /** Messaged today: when, and by whom. */
    opened_at: z.string().nullable(),
    opened_by: z.string().nullable(),
});

const daySchema = z.object({
    goal: z.number(),
    opened: z.number(),
    /** Quiet customers not messaged yet, by the customer numbers (refreshed on a timer): "is anyone left", not an exact count. */
    quiet_total: z.number(),
    /** The shop's own wording; null = Fermi's ready text. */
    message: z.string().nullable(),
    people: z.array(personSchema),
    /** The last 28 days. `weeks`: customers who came back, oldest week first. */
    results: z.object({ messages: z.number(), returned: z.number(), sales: z.number(), weeks: z.array(z.number()) }),
});

const markSchema = z.object({ state: z.enum(["saved", "already", "stopped"]), by: z.string().nullish() });

export type WinBackPerson = z.infer<typeof personSchema>;
export type WinBackDay = z.infer<typeof daySchema>;
export type WinBackAction = "opened" | "skipped" | "stop";

const keyOf = (tenantId: string | null | undefined) => ["win-back", tenantId] as const;

/** Today's quiet customers and what the last messages brought back. */
export function useWinBackDay() {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: keyOf(tenantId),
        enabled: !!session && clientReady && !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<WinBackDay> => {
            const { data, error } = await supabase.rpc("win_back_today");
            if (error) throw error;
            return daySchema.parse(data);
        },
    });
}

function withMark(day: WinBackDay, phone: string, action: WinBackAction): WinBackDay {
    if (action !== "opened") return { ...day, people: day.people.filter((p) => p.phone !== phone) };
    const fresh = day.people.some((p) => p.phone === phone && !p.opened_at);
    return {
        ...day,
        opened: day.opened + (fresh ? 1 : 0),
        people: day.people.map((p) => (p.phone === phone ? { ...p, opened_at: p.opened_at ?? new Date().toISOString() } : p)),
    };
}

/** Marking, taking a mark back, and the shop's own wording. The list is read again after each. */
export function useWinBackActions() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const key = keyOf(tenantId);
    const MARK = ["win-back-mark"];
    // Quick taps overlap: only the last one to finish reads the list again.
    const readAgain = () => {
        if (queryClient.isMutating({ mutationKey: MARK }) === 1) void queryClient.invalidateQueries({ queryKey: key });
    };

    const mark = useMutation({
        mutationKey: MARK,
        mutationFn: async ({ phone, action }: { phone: string; action: WinBackAction }) => {
            const { data, error } = await supabase.rpc("win_back_mark", { p_phone: phone, p_action: action });
            if (error) throw error;
            return markSchema.parse(data);
        },
        onMutate: async ({ phone, action }) => {
            await queryClient.cancelQueries({ queryKey: key });
            queryClient.setQueryData<WinBackDay>(key, (day) => day && withMark(day, phone, action));
        },
        onSettled: readAgain,
    });

    const undo = useMutation({
        mutationKey: MARK,
        mutationFn: async (phone: string) => {
            const { error } = await supabase.rpc("win_back_undo", { p_phone: phone });
            if (error) throw error;
        },
        onSettled: readAgain,
    });

    const saveWording = useMutation({
        mutationFn: async (message: string) => {
            const { error } = await supabase.rpc("win_back_save_message", { p_message: message });
            if (error) throw error;
        },
        onSuccess: (_, message) => {
            queryClient.setQueryData<WinBackDay>(key, (day) => day && { ...day, message: message.trim() || null });
        },
    });

    return { mark, undo, saveWording };
}
