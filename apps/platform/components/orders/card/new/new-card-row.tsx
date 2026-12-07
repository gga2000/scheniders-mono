"use client";

import { NewCardCustomer } from "./new-card-customer";
import { NewCardMiddle } from "./new-card-middle";
import { NewCardAddress } from "./new-card-address";
import { NewCardPrice } from "./new-card-price";
import { NewCardTopLine } from "./new-card-top-line";
import { FullCardActions } from "../full-card-actions";
import { WhatsAppStepsStrip } from "../whatsapp-steps-strip";
import type { OrderCardModel } from "../use-order-card-model";

const DIVIDER = "h-16 w-px flex-shrink-0 bg-[var(--card-border)] dark:bg-white/5";

/**
 * The new full card's one line (computer screens, 1280 px and wider; Ali,
 * 2026-12-07 rounds 1-7): customer | products + phone | address | money |
 * top line over the buttons tray. Same model and the same shared pieces as
 * the classic card, so every chip, edit and action keeps working.
 */
export function NewCardRow({ m }: { m: OrderCardModel }) {
    const { order, onViewDetails } = m;
    return (
        <>
            <NewCardCustomer m={m} />
            <div data-card-area="divider" className={DIVIDER} />
            <NewCardMiddle m={m} />
            <NewCardAddress m={m} />
            <NewCardPrice m={m} />
            <div className={DIVIDER} />
            {/* The top line hangs from the column's top-right corner and may reach
                left over the money column (it never wraps, never widens the column). */}
            <div data-card-area="actions" className="relative flex flex-shrink-0 flex-col items-end self-stretch pt-8">
                <NewCardTopLine m={m} />
                <div className="flex flex-1 items-center">
                    <FullCardActions m={m} footer={<WhatsAppStepsStrip order={order} docked={m.actionDock} onOpenHistory={() => onViewDetails(order)} />} />
                </div>
            </div>
        </>
    );
}
