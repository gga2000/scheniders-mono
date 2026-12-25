"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isPlanFeature, type PlanFeature } from "@scheniders/shared/plan-features";
import { useAuth } from "@/components/auth/auth-provider";
import { authedFetch, readApiJson, type ApiReply } from "@/lib/authed-fetch";
import type { LookChangeReply, LookChangeRequest, LookChoice, ShopLooksReply, TriedLookReply } from "@/lib/look-switch/contract";

/** The server's no. `feature` is the tool the shop's plan does not open, when that is why. */
export class LookRefused extends Error {
    constructor(
        readonly reason: string,
        readonly feature: PlanFeature | null,
    ) {
        super(reason);
        this.name = "LookRefused";
    }
}

async function read<T>(response: Response): Promise<T> {
    const reply = await readApiJson<ApiReply<T> & { feature?: string }>(response);
    if (reply.success) return reply.data;
    throw new LookRefused(reply.error ?? "", reply.feature && isPlanFeature(reply.feature) ? reply.feature : null);
}

const send = <T>(step: "try" | "change" | "back", body: object = {}): Promise<T> =>
    authedFetch(`/api/store-looks/${step}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    }).then(read<T>);

/** One after another: a shop has one look being tried on, and one look. */
const IN_TURN = { id: "store-looks" };

const looksKey = (tenantId: string | null) => ["shop-looks", tenantId] as const;

/** The shop's own look, for its admins: which it is, which one waits, which one to go back to. */
export function useShopLooks() {
    const { tenantId, role } = useAuth();
    return useQuery({
        queryKey: looksKey(tenantId),
        enabled: !!tenantId && role === "admin",
        queryFn: () => authedFetch("/api/store-looks").then(read<ShopLooksReply>),
        staleTime: 60_000,
    });
}

/** What a change leaves behind: the shop's new status at once, and everything read from the store again. */
function useSettle() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return ({ status }: LookChangeReply) => {
        queryClient.setQueryData<ShopLooksReply>(looksKey(tenantId), (was) => was && { ...was, status });
        void queryClient.invalidateQueries({ queryKey: looksKey(tenantId) });
        void queryClient.invalidateQueries({ queryKey: ["tenant-store", tenantId] });
        // The product page asks for a size where the look draws it (hooks/use-store-looks).
        void queryClient.invalidateQueries({ queryKey: ["store-looks", tenantId] });
    };
}

export function useChangeLook() {
    const settle = useSettle();
    return useMutation({ scope: IN_TURN, mutationFn: (wanted: LookChangeRequest) => send<LookChangeReply>("change", wanted), onSuccess: settle });
}

export function useLookBack() {
    const settle = useSettle();
    return useMutation({ scope: IN_TURN, mutationFn: () => send<LookChangeReply>("back"), onSuccess: settle });
}

/** The merchant's shop as the server dressed it. */
export interface WornLook {
    look: string;
    reply: TriedLookReply;
    /** Goes up each time it is dressed: the address can be the same, the shop behind it is not. */
    fit: number;
}

/**
 * The merchant's shop, put in one look after another. What is worn is always
 * the last thing asked for; until that is ready the one before stays on.
 */
export function useFitting() {
    const [choice, setChoice] = useState<LookChoice | null>(null);
    const [worn, setWorn] = useState<WornLook | null>(null);
    const wear = useMutation({ scope: IN_TURN, mutationFn: (wanted: LookChoice) => send<TriedLookReply>("try", wanted) });

    const put = (wanted: LookChoice) => {
        setChoice(wanted);
        // These run for the last call only, whatever answers first.
        wear.mutate(wanted, { onSuccess: (reply) => setWorn((was) => ({ look: wanted.look, reply, fit: (was?.fit ?? 0) + 1 })) });
    };
    return { choice, worn, put, dressing: wear.isPending, error: wear.error };
}
export type Fitting = ReturnType<typeof useFitting>;
