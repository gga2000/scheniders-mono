import type { SwapMoney } from "./state";

/**
 * The ready answers to "how much?" on a refund or a swap, one press each.
 * Every one is an amount the database allows; the amount box beside them
 * still takes any other. To offer another answer, add it to a list here and
 * its words to AfterSaleChoices.
 */
export type AfterSaleChoiceId = "all" | "less-fee" | "first-price" | "difference-only" | "pays-difference" | "fee-only" | "free";

export interface AfterSaleChoice {
    id: AfterSaleChoiceId;
    /** Refund: what the customer gets. Swap: what the courier collects (below zero: hands over). */
    amount: number;
    /** The trip's fee is on the customer. */
    chargeFee: boolean;
    /** Not the worked-out amount, so it is sent as one set by hand. */
    byHand: boolean;
}

/** `fee` is what the store keeps for the pickup, 0 when nothing is picked up. */
export function refundChoices({ itemsTotal, fee, swap }: { itemsTotal: number; fee: number; swap: SwapMoney | null }): AfterSaleChoice[] {
    if (itemsTotal <= 0) return [];
    const choices: AfterSaleChoice[] = [{ id: "all", amount: itemsTotal, chargeFee: false, byHand: false }];
    if (fee > 0 && fee < itemsTotal) {
        choices.push({ id: "less-fee", amount: itemsTotal - fee, chargeFee: true, byHand: false });
    }
    if (swap && swap.difference > 0 && swap.first + swap.difference === itemsTotal) {
        if (swap.first > 0) choices.push({ id: "first-price", amount: swap.first, chargeFee: false, byHand: true });
        choices.push({ id: "difference-only", amount: swap.difference, chargeFee: false, byHand: true });
    }
    return choices;
}

/** `difference` = new items − what was paid for the old ones; `chargeFee` = who pays the trip now. */
export function swapChoices({ difference, fee, chargeFee }: { difference: number; fee: number; chargeFee: boolean }): AfterSaleChoice[] {
    const feeOn = chargeFee && fee > 0;
    const choices: AfterSaleChoice[] = [];
    if (difference !== 0) {
        choices.push({ id: "pays-difference", amount: difference + (feeOn ? fee : 0), chargeFee: feeOn, byHand: false });
    }
    if (fee > 0) choices.push({ id: "fee-only", amount: fee, chargeFee: true, byHand: difference !== 0 });
    choices.push({ id: "free", amount: 0, chargeFee: false, byHand: difference !== 0 });
    return choices;
}
