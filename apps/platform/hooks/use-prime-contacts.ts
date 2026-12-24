"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { authedFetch } from "@/lib/authed-fetch";

const answerSchema = z.object({ contacts: z.array(z.object({ name: z.string(), phone: z.string() })), message: z.string().nullable() });
export type PrimeContactsView = z.infer<typeof answerSchema>;

const URL = "/api/prime/contacts";
const contactsKey = (tenantId: string | null | undefined) => ["prime-contacts", tenantId] as const;

/** The numbers the store keeps for Prime and its wording of the pickup message, and the administrator's save. */
export function usePrimeContacts(enabled: boolean) {
    const { session, tenantId } = useAuth();
    const queryClient = useQueryClient();
    const query = useQuery({
        queryKey: contactsKey(tenantId),
        enabled: enabled && !!session?.access_token,
        staleTime: 10 * 60_000,
        queryFn: async () => {
            const res = await authedFetch(URL);
            if (!res.ok) throw new Error(`Prime contacts failed: ${res.status}`);
            return answerSchema.parse(await res.json());
        },
    });
    /** False when the server refused the numbers as typed; throws when it could not be reached. */
    const save = async (next: PrimeContactsView): Promise<boolean> => {
        const res = await authedFetch(URL, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
        if (res.status === 400) return false;
        if (!res.ok) throw new Error(`Saving Prime contacts failed: ${res.status}`);
        queryClient.setQueryData(contactsKey(tenantId), answerSchema.parse(await res.json()));
        return true;
    };
    return { data: query.data, isPending: query.isPending, isError: query.isError, save };
}
