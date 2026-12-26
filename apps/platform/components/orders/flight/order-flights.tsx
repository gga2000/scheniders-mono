"use client";

import { Component } from "react";
import type { Order } from "@/lib/supabase";
import { listHasChanged } from "@/components/orders/liquid/awaited-cards";
import { findCard, pictureOf, placeOf } from "./card-on-page";
import { expectedMoves, flyAway, flyHome, forgetMove, watchPresses, type ExpectedMove, type MovedCard } from "./order-flight";

interface Props {
    /** The orders the list shows, in its order. */
    orders: readonly Order[];
}
interface Moved {
    move: ExpectedMove;
    how: "left" | "came" | "stayed";
    /** The card as it was, unless the move ends on it. */
    card: Pick<MovedCard, "copy" | "place"> | null;
}

/**
 * Watches the orders list for a card the merchant has just moved, and for the
 * card of an order that is arriving (components/orders/liquid). A class,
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
            else if (now?.status === move.status) moves.push({ move, how: was ? "stayed" : "came", card: was && !move.undo ? copyCard(move.id) : null });
        }
        return moves;
    }

    componentDidUpdate(_: Props, __: unknown, moves: Moved[]) {
        listHasChanged();
        for (const { move, how, card } of moves) {
            // It is in the list, back where it was: the drop goes to the card. A card out of view is not looked for.
            const element = how === "left" ? null : findCard(move.id);
            const place = element && placeOf(element);
            if (element && place && (how === "came" || move.undo)) flyHome(move, { element, place, hidden: how === "came" });
            else flyAway(move, card && { ...card, stays: element });
        }
    }

    render() {
        return null;
    }
}

/** The card as it stands on the page, if it is in view. */
function copyCard(id: string): Moved["card"] {
    const card = findCard(id);
    const place = card && placeOf(card);
    if (!card || !place) return null;
    const copy = pictureOf(card);
    copy.style.position = "static";
    return { copy, place };
}
