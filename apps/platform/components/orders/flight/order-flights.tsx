"use client";

import { Component } from "react";
import type { Order } from "@/lib/supabase";
import { findCard, pictureOf, placeOf } from "./card-on-page";
import { expectedMoves, flyAway, flyHome, forgetMove, watchPresses, type ExpectedMove } from "./order-flight";

interface Props {
    /** The orders the list shows, in its order. */
    orders: readonly Order[];
}
type Moved = { move: ExpectedMove } & (
    | { how: "left"; card: { copy: HTMLElement; place: DOMRect } | null }
    | { how: "came" | "stayed" }
);

/**
 * Watches the orders list for a card the merchant has just moved. A class,
 * because only `getSnapshotBeforeUpdate` sees the page after React knows a card
 * is leaving and before it is gone: the last moment to copy it.
 */
export class OrderFlights extends Component<Props> {
    private stop?: () => void;

    componentDidMount() {
        this.stop = watchPresses();
    }

    componentWillUnmount() {
        this.stop?.();
        expectedMoves().forEach(forgetMove);
    }

    shouldComponentUpdate(next: Props) {
        return next.orders !== this.props.orders;
    }

    getSnapshotBeforeUpdate(previous: Props): Moved[] {
        const moves: Moved[] = [];
        for (const move of expectedMoves()) {
            const was = previous.orders.some((order) => order.id === move.id);
            const now = this.props.orders.find((order) => order.id === move.id);
            if (was && !now) moves.push({ move, how: "left", card: copyCard(move.id) });
            else if (now?.status === move.status) moves.push({ move, how: was ? "stayed" : "came" });
        }
        return moves;
    }

    componentDidUpdate(_: Props, __: unknown, moves: Moved[]) {
        for (const moved of moves) {
            const { move, how } = moved;
            // It is in the list, back where it was: the tag goes to the card. A card out of view is not looked for.
            const element = how === "came" || (how === "stayed" && move.undo) ? findCard(move.id) : null;
            const place = element && placeOf(element);
            if (element && place) flyHome(move, { element, place, hidden: how === "came" });
            else flyAway(move, how === "left" ? moved.card : null);
        }
    }

    render() {
        return null;
    }
}

/** The card as it stands on the page, if it is in view. */
function copyCard(id: string): { copy: HTMLElement; place: DOMRect } | null {
    const card = findCard(id);
    const place = card && placeOf(card);
    if (!card || !place) return null;
    const copy = pictureOf(card);
    copy.style.position = "static";
    return { copy, place };
}
