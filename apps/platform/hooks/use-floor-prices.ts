"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { productRepository } from "@/lib/repositories/product-repository";
import { lineFloor } from "@/lib/orders/floor-room";
import type { OrderItem } from "@/types/order";

export const floorPricesKey = (tenantId: string | null | undefined) => ["floor-prices", tenantId] as const;

/** «آخر سعر» of each line, in the lines' order; null where the merchant set none. */
export function useLineFloors(lines: readonly OrderItem[], enabled = true): readonly (number | null)[] {
    const { tenantId } = useAuth();
    const { products } = useProductsCrud();
    const { data: floors } = useQuery({
        queryKey: floorPricesKey(tenantId),
        enabled: enabled && !!tenantId,
        staleTime: 5 * 60 * 1000,
        queryFn: () => productRepository.getFloorPrices(tenantId ?? ""),
    });
    const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    return lines.map((line) => (enabled && floors && line.product_id ? lineFloor(line, floors.get(line.product_id), byId.get(line.product_id)) : null));
}
