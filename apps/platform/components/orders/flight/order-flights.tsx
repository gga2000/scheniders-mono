"use client";

import { Component } from "react";
import type { Order } from "@/lib/supabase";
import { findCard, pictureOf, placeOf } from "./card-on-page";
import { expectedMoves, flyMove, forgetMove, watchPresses } from "./order-flight";

interface Props {
    /** The orders the list shows, in its order. */
    orders: readonly Order[];
}
type Leaving = { id: string; card: { copy: HTMLElement; place: DOMRect } | null };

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
        for (const id of [...expectedMoves().keys()]) forgetMove(id);
    }

    shouldComponentUpdate(next: Props) {
        return next.orders !== this.props.orders;
    }

    getSnapshotBeforeUpdate(previous: Props): Leaving[] {
        const moves: Leaving[] = [];
        for (const [id, move] of expectedMoves()) {
            if (!previous.orders.some((order) => order.id === id)) continue;
            const now = this.props.orders.find((order) => order.id === id);
            if (!now) moves.push({ id, card: copyCard(id) });
            else if (now.status === move.status) moves.push({ id, card: null });
        }
        return moves;
    }

    componentDidUpdate(_: Props, __: unknown, moves: Leaving[]) {
        for (const { id, card } of moves) flyMove(id, card);
    }

    render() {
        return null;
    }
}

/** The card as it stands on the page, if it is in view. */
function copyCard(id: string): Leaving["card"] {
    const card = findCard(id);
    const place = card && placeOf(card);
    if (!card || !place) return null;
    const copy = pictureOf(card);
    copy.style.position = "static";
    return { copy, place };
}
