import { mergeOrderItems } from "@/lib/merge-order-items";
import { orderItemLabel } from "@/lib/orders/item-label";
import { totalPieces } from "@/lib/orders/fold-lines";
import { lineQuantityText, soldBy } from "@scheniders/shared";
import { partitionByShipDay } from "@/lib/order-bulk-scope";
import type { Order } from "@/lib/supabase";

/** Why an order in the dispatch queue needs a second look before it ships. */
export interface QueueFlags {
    /** Already printed at least once. */
    reprint: boolean;
    /** Postponed to a later day: not today's shipment. */
    scheduledLater: boolean;
    missingPhone: boolean;
    missingAddress: boolean;
}

type FlagInput = Pick<Order, "print_count" | "scheduled_date" | "phone" | "address_details" | "city">;

export function getQueueFlags(order: FlagInput, now: number = Date.now()): QueueFlags {
    const { scheduledLater } = partitionByShipDay([order], now);
    return {
        reprint: (order.print_count ?? 0) > 0,
        scheduledLater: scheduledLater.length > 0,
        missingPhone: !order.phone?.trim(),
        missingAddress: !order.city?.trim() || !order.address_details?.trim(),
    };
}

export function hasBlockingFlag(flags: QueueFlags): boolean {
    return flags.missingPhone || flags.missingAddress;
}

/**
 * Ticked on the desk until the user changes it: everything that can print and
 * isn't postponed to a later day or waiting on a shopper who asked to cancel. While the setup guide practises on the desk
 * (`practiceOnly`), only test orders start ticked, so one click on the ship
 * button never takes a real order along with the practice ones (new-merchant
 * test, 29 Nov).
 */
export function tickedOnDesk(order: FlagInput & Pick<Order, "is_test" | "shopper_request">, practiceOnly: boolean, now: number = Date.now()): boolean {
    const flags = getQueueFlags(order, now);
    return !hasBlockingFlag(flags) && !flags.scheduledLater && order.shopper_request !== "cancel" && (!practiceOnly || order.is_test === true);
}

/**
 * Packing groups of the desk, in the order the team packs them: one group per
 * product shared by two or more one-piece orders (biggest first), the remaining
 * one-piece orders, then the orders of more than one piece: the same set of
 * products asked by two or more orders packs together as one group (a bundle),
 * the rest split into 2-3 pieces and 4 pieces or more, then replacements and
 * refunds. Labels print in this order so each group comes off the printer together.
 */
export type PackKind = "item" | "single" | "bundle" | "multi" | "big" | "replacement" | "refund";

export interface PackGroup<T> {
    /** Stable id: `item:<product>`, `bundle:<what is inside>` or the kind. */
    key: string;
    kind: PackKind;
    /** The product name of an `item` group; what a `bundle` holds, as «انفوي + فيوجن ×2». */
    item?: string;
    orders: T[];
}

type PackInput = Pick<Order, "items" | "is_return" | "is_replacement">;

/** From this many pieces an order of several pieces packs with the big ones. */
export const BIG_ORDER_PIECES = 4;

/** Exactly one piece puts an order in that product's group; 2-3 pieces is `multi`, 4 or more is `big`. */
export function packKey(order: PackInput): { kind: Exclude<PackKind, "single" | "bundle">; item?: string } {
    if (order.is_return) return { kind: "refund" };
    if (order.is_replacement) return { kind: "replacement" };
    const lines = mergeOrderItems(order.items);
    const pieces = totalPieces(lines);
    // One bag of a product sold by the kilo is one piece: it groups with the same product at the same amount.
    if (lines.length === 1 && pieces === 1) return { kind: "item", item: soldBy(lines[0]) ? `${lines[0].name} ${lineQuantityText(lines[0])}` : lines[0].name };
    return { kind: pieces >= BIG_ORDER_PIECES ? "big" : "multi" };
}

/** What an order of several pieces holds, the same for every order with the same products, sizes and counts. */
function bundleOf(order: PackInput): { id: string; name: string } {
    const lines = mergeOrderItems(order.items)
        .map((line) => ({ label: orderItemLabel(line), qty: line.quantity ?? 1, amount: soldBy(line) ? lineQuantityText(line) : null }))
        .sort((a, b) => a.label.localeCompare(b.label, "ar") || a.qty - b.qty);
    return {
        id: lines.map((l) => `${l.label}\u0000${l.qty}`).join("\u0001"),
        name: lines.map((l) => (l.amount ? `${l.label} ${l.amount}` : l.qty > 1 ? `${l.label} ×${l.qty}` : l.label)).join(" + "),
    };
}

const KIND_RANK: Record<PackKind, number> = { item: 0, single: 1, bundle: 2, multi: 3, big: 4, replacement: 5, refund: 6 };

/** The queue split into packing groups; orders keep their incoming order inside a group. */
export function groupForPacking<T extends PackInput>(orders: readonly T[]): PackGroup<T>[] {
    const groups = new Map<string, PackGroup<T>>();
    const position = new Map(orders.map((order, i) => [order, i] as const));
    for (const order of orders) {
        const { kind, item } = packKey(order);
        let key: string = kind;
        let group: PackGroup<T> | undefined;
        if (kind === "item") key = `item:${item}`;
        else if (kind === "multi" || kind === "big") {
            const bundle = bundleOf(order);
            key = `bundle:${bundle.id}`;
            group = groups.get(key) ?? { key, kind: "bundle", item: bundle.name, orders: [] };
        }
        group = group ?? groups.get(key) ?? { key, kind, item, orders: [] };
        group.orders.push(order);
        groups.set(key, group);
    }
    // A product or a set only one order asks for is not a group: those orders pack with their kind.
    const singles: PackGroup<T> = { key: "single", kind: "single", orders: [] };
    const multi: PackGroup<T> = { key: "multi", kind: "multi", orders: [] };
    const big: PackGroup<T> = { key: "big", kind: "big", orders: [] };
    for (const [key, group] of groups) {
        if (group.orders.length >= 2 || (group.kind !== "item" && group.kind !== "bundle")) continue;
        groups.delete(key);
        if (group.kind === "item") singles.orders.push(...group.orders);
        else (packKey(group.orders[0]).kind === "big" ? big : multi).orders.push(...group.orders);
    }
    for (const rest of [singles, multi, big]) {
        // Back in the order they came in, not the order their sets were first seen.
        rest.orders.sort((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0));
        if (rest.orders.length > 0) groups.set(rest.key, rest);
    }
    return [...groups.values()].sort(
        (a, b) =>
            KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
            b.orders.length - a.orders.length ||
            (a.item ?? "").localeCompare(b.item ?? "", "ar")
    );
}

/** Up to this many orders a group is small enough to share its row on the desk with its neighbours. */
export const SHARED_ROW_ORDERS = 3;

/**
 * The desk's rows: a big group has its own, small groups that follow each other
 * share one. The packing order never changes, so what is on screen still reads
 * in the order the labels print.
 */
export function deskRows<T>(groups: readonly PackGroup<T>[]): PackGroup<T>[][] {
    const rows: PackGroup<T>[][] = [];
    let shared: PackGroup<T>[] | null = null;
    for (const group of groups) {
        if (group.orders.length > SHARED_ROW_ORDERS) {
            shared = null;
            rows.push([group]);
        } else if (shared) shared.push(group);
        else rows.push((shared = [group]));
    }
    return rows;
}
