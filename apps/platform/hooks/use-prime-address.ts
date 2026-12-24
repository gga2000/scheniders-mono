"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { authedFetch } from "@/lib/authed-fetch";
import type { PrimeAddressAnswer } from "@/lib/prime/address-answer";

const URL = "/api/prime/address-request";
const answersSchema = z.object({
    answers: z.array(z.object({ orderId: z.string(), address: z.string(), lat: z.number().nullable(), lng: z.number().nullable(), answeredAt: z.string() })),
});
const linkSchema = z.object({ url: z.string().url() });

/** The addresses customers wrote through their links, by order id; read again every two minutes while the page is open. */
export function usePrimeAddressAnswers(enabled: boolean): ReadonlyMap<string, PrimeAddressAnswer> {
    const { session, tenantId } = useAuth();
    const { data } = useQuery({
        queryKey: ["prime-address-answers", tenantId],
        enabled: enabled && !!session?.access_token,
        staleTime: 60_000,
        refetchInterval: 120_000,
        queryFn: async () => {
            const res = await authedFetch(URL);
            if (!res.ok) throw new Error(`Customer addresses failed: ${res.status}`);
            return answersSchema.parse(await res.json()).answers;
        },
    });
    return useMemo(() => new Map((data ?? []).map((answer) => [answer.orderId, answer])), [data]);
}

/** The link to send one order's customer. */
export function usePrimeAddressLink(): (orderId: string) => Promise<string> {
    return useCallback(async (orderId) => {
        const res = await authedFetch(URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }) });
        if (!res.ok) throw new Error(`Address link failed: ${res.status}`);
        return linkSchema.parse(await res.json()).url;
    }, []);
}
