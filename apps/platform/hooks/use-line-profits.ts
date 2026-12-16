"use client";

import { useAuth } from "@/hooks/use-auth";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useOrderCostSnapshots } from "@/hooks/use-order-cost-snapshots";
import { resolveOrderLineCost } from "@/lib/finance/item-cost";
import { linePaidShares } from "@/lib/orders/line-shares";
import { canAccessRoute } from "@/lib/route-permissions";
import type { Order, OrderItem } from "@/types/order";

/** From this many lines the order window says what each line earns (idea 17). */
export const LINE_PROFIT_FROM = 3;

const NONE: readonly (number | null)[] = [];

/**
 * What each line of the saved order earns: what the customer pays for it
 * after the order's discount (lib/orders/line-shares) minus what its pieces
 * cost (frozen at delivery, else the cost on file). Null for a line whose cost
 * is unknown. Empty for a member who may not see money, for refunds and
 * replacements, and for orders under LINE_PROFIT_FROM lines.
 */
export function useLineProfits(order: Order, lines: readonly OrderItem[]): readonly (number | null)[] {
    const { role, permissions } = useAuth();
    const allowed = canAccessRoute("/finances", role, permissions)
        && lines.length >= LINE_PROFIT_FROM
        && !order.is_return && !order.is_replacement;
    const { products } = useProductsCrud();
    const snapshots = useOrderCostSnapshots(allowed);
    if (!allowed) return NONE;
    const paid = linePaidShares(lines, Number(order.discount_amount) || 0);
    return lines.map((line, index) => {
        const cost = resolveOrderLineCost(order, index, line, products, snapshots);
        return cost.known ? paid[index] - Math.round(cost.cost) : null;
    });
}
