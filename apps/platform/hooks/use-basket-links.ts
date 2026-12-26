"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { authedFetch, readApiJson } from "@/lib/authed-fetch";
import { resendUntilAnswered } from "@/lib/connection";
import {
    BASKET_LIST_COLUMNS,
    BASKET_LIST_LIMIT,
    basketRowSchema,
    basketsListedSince,
    sentBasketSchema,
    type BasketRow,
    type SentBasket,
} from "@/lib/orders/basket-list";
import { parseCreateOrderDraft, type CreateOrderDraft } from "@/lib/orders/create-order-draft";
import { supabase } from "@/lib/supabase";

const URL = "/api/orders/basket-links";
/** While someone looks at a basket, this often it is asked whether the customer opened or ordered it. */
const WATCH_EVERY_MS = 10_000;
/** A chat waits for the link, so a dropped line is tried again twice and no longer. */
const RESEND_WAITS = [1_000, 3_000] as const;

const keyOf = (tenantId: string | null) => ["basket-links", tenantId] as const;

/**
 * The baskets the team sent, newest first (lib/orders/basket-list.ts).
 * Filtered to the current shop here, not left to RLS: a member of two shops
 * may read both shops' baskets and must see only this one's.
 */
export function useBasketLinks({ enabled, watching }: { enabled: boolean; watching: boolean }) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keyOf(tenantId),
        enabled: enabled && tenantId !== null,
        staleTime: 30_000,
        refetchInterval: watching ? WATCH_EVERY_MS : false,
        queryFn: async (): Promise<BasketRow[]> => {
            if (!tenantId) return [];
            const { data, error } = await supabase
                .from("basket_links")
                .select(BASKET_LIST_COLUMNS)
                .eq("tenant_id", tenantId)
                .gte("sent_at", basketsListedSince(Date.now()))
                .order("sent_at", { ascending: false })
                .limit(BASKET_LIST_LIMIT);
            if (error) throw error;
            return z.array(basketRowSchema).parse(data);
        },
    });
}

const refusals = ["ordered", "gone", "invalid", "too_many", "TENANT_PAUSED"] as const;
const answerSchema = z.discriminatedUnion("success", [
    z.object({ success: z.literal(true), basket: sentBasketSchema }),
    z.object({
        success: z.literal(false),
        error: z.string(),
        code: z.string().optional(),
        order: z.object({ id: z.string(), number: z.string() }).nullish(),
    }),
]);

export type BasketRefusal = (typeof refusals)[number];
export type BasketAnswer =
    | { ok: true; basket: SentBasket }
    /** `order`: the one already made, when the reason is "ordered" and it still exists. */
    | { ok: false; reason: BasketRefusal; order: { id: string; number: string } | null };

/** `credit`: the sorry credit the window took off, or 0. */
type Ask = { action: "send"; id: string; draft: CreateOrderDraft; credit: number } | { action: "renew"; id: string };

async function ask(body: Ask): Promise<BasketAnswer> {
    // Safe to send again: the form made the basket's id, so a repeat finds the same basket and the same link.
    const res = await resendUntilAnswered(
        () => authedFetch(URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
        { waits: RESEND_WAITS },
    );
    const answer = answerSchema.parse(await readApiJson(res));
    if (answer.success) return { ok: true, basket: answer.basket };
    const reason = refusals.find((known) => known === (answer.code ?? answer.error));
    if (!reason) throw new Error(`Basket link refused: ${res.status} ${answer.error}`);
    return { ok: false, reason, order: answer.order ?? null };
}

/** Saves the form as a basket ("send"), or gives a sent one three more days ("renew"); the list is read again after each. */
export function useBasketLink() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ask,
        onSettled: () => queryClient.invalidateQueries({ queryKey: keyOf(tenantId) }),
    });
}

/** The New order form a basket was sent from. Read when a basket is opened again, so the list stays light. */
export function useBasketDraft(): (id: string) => Promise<CreateOrderDraft> {
    const { tenantId } = useAuth();
    return async (id) => {
        if (!tenantId) throw new Error("No active tenant");
        const { data, error } = await supabase.from("basket_links").select("draft").eq("tenant_id", tenantId).eq("id", id).single();
        if (error) throw error;
        const draft = parseCreateOrderDraft(data.draft);
        if (!draft) throw new Error("A basket's form this release cannot read");
        return draft;
    };
}
