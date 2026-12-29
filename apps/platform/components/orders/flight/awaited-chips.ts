// The status chips an order is on its way to. Their numbers wait for it, and
// roll as it lands (awaited-count.tsx).

import { isOrderChipId, type OrderChipId } from "@/lib/orders/order-chips";

const waiting = new Set<OrderChipId>();
const listeners = new Set<() => void>();

const changed = () => listeners.forEach((listener) => listener());

/** For the chips: subscribe, then ask `isAwaited`. */
export function onAwaitedChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}
export const isAwaited = (chip: string): boolean => isOrderChipId(chip) && waiting.has(chip);

export function awaitOn(chip: OrderChipId): void {
    waiting.add(chip);
    changed();
}

export function land(chip: OrderChipId): void {
    if (waiting.delete(chip)) changed();
}
