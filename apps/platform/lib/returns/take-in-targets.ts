/** What to file many returned parcels with, and the ones nobody has given a reason for. */
export interface TakeInPlan<T, D> {
    targets: { order: T; reasonLabel: string; dest: D }[];
    noReason: T[];
}

/**
 * A parcel is always filed with the courier's own reason. `asked`, the reason
 * the merchant picked for the lot, stands in only where the courier gave none;
 * with neither, the parcel is left where it is.
 */
export function takeInTargets<T extends { id: string }, D>(
    orders: readonly T[],
    courierReason: (orderId: string) => string,
    asked: string,
    dest: D,
): TakeInPlan<T, D> {
    const plan: TakeInPlan<T, D> = { targets: [], noReason: [] };
    for (const order of orders) {
        const reasonLabel = courierReason(order.id) || asked;
        if (reasonLabel) plan.targets.push({ order, reasonLabel, dest });
        else plan.noReason.push(order);
    }
    return plan;
}
