"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/hooks/use-auth";
import { authedFetch } from "@/lib/authed-fetch";
import { waseetAccessSchema, type WaseetAccess } from "@/lib/waseet-access";

const replySchema = z.object({ success: z.literal(true), data: waseetAccessSchema });

/**
 * Whether this store is switched on for Al-Waseet and what the caller may do
 * there (GET /api/waseet/access). The Waseet screens read it before offering
 * anything that calls the courier (C8).
 */
export function useWaseetAccess() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["waseet", "access", tenantId],
        enabled: !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: async (): Promise<WaseetAccess> => {
            const res = await authedFetch("/api/waseet/access");
            if (!res.ok) throw new Error(`waseet access: ${res.status}`);
            return replySchema.parse(await res.json()).data;
        },
    });
}
