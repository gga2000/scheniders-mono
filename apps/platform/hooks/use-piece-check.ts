"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { supabase } from "@/lib/supabase";
import type { Database } from "@scheniders/supabase";

export type CopiedPiece = Database["public"]["Functions"]["copied_pieces"]["Returns"][number];

const NONE: CopiedPiece[] = [];

/** Makes new sticker codes for a product (public.make_piece_stickers); each is made once and never again. */
export function useMakePieceStickers() {
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async ({ productId, count }: { productId: string; count: number }): Promise<string[]> => {
            const { data, error } = await supabase.rpc("make_piece_stickers", { p_tenant_id: tenantId ?? "", p_product_id: productId, p_count: count });
            if (error) throw error;
            return data;
        },
    });
}

/** The codes more phones checked than one piece can meet (public.copied_pieces). Asked only while the shop has a product with the check on. */
export function useCopiedPieces(checking: boolean): CopiedPiece[] {
    const { tenantId } = useAuth();
    const canSee = usePermission().can(PERMISSIONS.EDIT_PRODUCTS);
    const { data } = useQuery({
        queryKey: ["copied-pieces", tenantId],
        enabled: checking && canSee && !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: async () => {
            const { data: rows, error } = await supabase.rpc("copied_pieces", { p_tenant_id: tenantId ?? "" });
            if (error) throw error;
            return rows;
        },
    });
    return data ?? NONE;
}
