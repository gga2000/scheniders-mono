"use client";

import type { MapOrder } from "@/lib/analytics/map-arrivals";
import type { TakeOff } from "./fly-from-place";
import { CARD_GAP, CARD_HEIGHT, PileCard } from "./pile-card";
import type { ArrivalStage, StagedArrival } from "./use-map-arrivals";

/** How many lie there; the next one is drawn too, on its way out. */
const SHOWN = 2;

/** The newest orders, the latest on top. An order on its way takes its place there only once it has taken off. */
export function OrderPile({ label, orders, arrivals, nameOf, codeOf, showsMoney, from, onStage, onPoint }: {
    label: string;
    /** The period's newest orders, newest first. */
    orders: readonly MapOrder[];
    arrivals: readonly StagedArrival[];
    nameOf: (code: string | null) => string | null;
    codeOf: (order: MapOrder) => string | null;
    showsMoney: boolean;
    /** Where a governorate stands on the screen now. */
    from: (code: string | null) => TakeOff;
    onStage: (key: string, stage: ArrivalStage) => void;
    onPoint: (code: string | null) => void;
}) {
    const notHere = new Set(arrivals.filter((arrival) => arrival.stage !== "landed").flatMap((arrival) => arrival.orders.map((order) => order.id)));
    const underWay = arrivals.filter((arrival) => arrival.stage === "lit" || arrival.stage === "flying").reverse();
    const lying = orders.filter((order) => !notHere.has(order.id));

    let slot = 0;
    const cards = [
        ...underWay.map((arrival) => ({ order: arrival.orders[0], arrival, slot: arrival.stage === "flying" ? slot++ : slot })),
        ...lying.map((order) => ({ order, arrival: null, slot: slot++ })),
    ].filter((card) => card.arrival || card.slot <= SHOWN);

    return (
        <ul aria-label={label} className="relative" style={{ height: SHOWN * CARD_HEIGHT + (SHOWN - 1) * CARD_GAP }}>
            {cards.map(({ order, arrival, slot: at }) => (
                <PileCard
                    key={order.id}
                    order={order}
                    place={nameOf(codeOf(order))}
                    price={showsMoney ? (order.price ?? null) : null}
                    slot={at}
                    coming={
                        arrival && {
                            orders: arrival.orders.length,
                            from: () => from(arrival.code),
                            onOff: () => onStage(arrival.key, "flying"),
                            onDown: () => onStage(arrival.key, "landed"),
                        }
                    }
                    onPoint={(pointed) => onPoint(pointed ? codeOf(order) : null)}
                />
            ))}
        </ul>
    );
}
