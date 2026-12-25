"use client";

import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { codeMarksById, codeMarkSchema, type CodeMark, type CodeMarks } from "@/lib/orders/code-marks";

const FRESH_FOR = 2 * 60_000;

function options(tenantId: string | null, held: boolean) {
    return {
        queryKey: ["offer-codes", tenantId, "order-marks"] as const,
        enabled: !!tenantId && !held,
        staleTime: FRESH_FOR,
        queryFn: async (): Promise<CodeMark[]> => {
            const { data, error } = await supabase.rpc("order_code_marks", { _tenant_id: tenantId! });
            if (error) throw error;
            return z.array(codeMarkSchema).parse(data ?? []);
        },
    } satisfies UseQueryOptions<CodeMark[]>;
}

/**
 * The code or creator behind each order, by order id; null until read. Read
 * once for the page. Only a shop whose orders carry codes asks again while the
 * page stays open, so new orders get their mark.
 */
export function useOrderCodeMarks(): CodeMarks | null {
    const { tenantId } = useAuth();
    const held = useSideReadsHeld();
    const { data } = useQuery({
        ...options(tenantId, held),
        refetchInterval: (query) => (query.state.data?.length ? FRESH_FOR : false),
        select: codeMarksById,
    });
    return data ?? null;
}

/** One order's mark, for its card and window. */
export function useOrderCodeMark(orderId: string): CodeMark | null {
    const { tenantId } = useAuth();
    const held = useSideReadsHeld();
    const { data } = useQuery({
        ...options(tenantId, held),
        select: (marks: CodeMark[]) => codeMarksById(marks).get(orderId) ?? null,
    });
    return data ?? null;
}
