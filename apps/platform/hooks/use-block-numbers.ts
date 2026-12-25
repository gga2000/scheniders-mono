import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";

/** Days a merchant can look back over; the counts are kept a little longer. */
export const BLOCK_NUMBER_DAYS = [1, 7, 30] as const;
export type BlockNumberDays = (typeof BLOCK_NUMBER_DAYS)[number];

const rowsSchema = z.array(
    z.object({ block_id: z.string(), reached: z.number().int(), tapped: z.number().int() }),
);

export interface PageBlockNumbers {
    /** Visits to the page. */
    visits: number;
    /** Per block id: visits that got to it, and that tapped something in it. */
    blocks: Map<string, { reached: number; tapped: number }>;
}

/** How far down one store page shoppers got, over the last `days` days. */
export function useBlockNumbers(tenantId: string | undefined, page: string, days: BlockNumberDays) {
    return useQuery({
        queryKey: ["storefront-block-numbers", tenantId, page, days],
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<PageBlockNumbers> => {
            if (!tenantId) throw new Error("no store");
            const { data, error } = await supabase.rpc("storefront_block_numbers", {
                _tenant_id: tenantId,
                _page: page,
                _days: days,
            });
            if (error) throw error;
            const rows = rowsSchema.parse(data);
            // The row without a block is the page itself.
            return {
                visits: rows.find((r) => r.block_id === "")?.reached ?? 0,
                blocks: new Map(rows.filter((r) => r.block_id !== "").map((r) => [r.block_id, r])),
            };
        },
    });
}
