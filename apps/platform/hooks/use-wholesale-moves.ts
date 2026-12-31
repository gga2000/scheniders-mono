"use client";

import { useCallback } from "react";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useWholesalePress } from "@/hooks/use-wholesale";
import type { Move, ShopLevel } from "@/lib/wholesale/schemas";
import { formatCount } from "@/lib/utils";

const LONG_ENOUGH_TO_UNDO = 12_000;

/** What crossing a move out did, and what bringing it back did. */
const DID: Record<Exclude<Move["kind"], "open">, readonly [out: string, back: string]> = {
    list: ["wholesale.did.listOut", "wholesale.did.listBack"],
    trial: ["wholesale.did.listOut", "wholesale.did.listBack"],
    pay: ["wholesale.did.payOut", "wholesale.did.payBack"],
    back: ["wholesale.did.returnOut", "wholesale.did.returnBack"],
    sold: ["wholesale.did.countOut", "wholesale.did.countBack"],
    tback: ["wholesale.did.countOut", "wholesale.did.countBack"],
};
/** What can be crossed out. An old account is changed with the shop's details. */
export interface CrossedMove {
    id: string;
    kind: keyof typeof DID;
    list_no: number | null;
    amount: number;
}

/**
 * The buttons on one line of a shop's book. Each says what happened and has its
 * way back in the same message: a crossed-out line is brought back, one brought
 * back is crossed out again.
 */
export function useWholesaleMoves() {
    const { t } = useLanguage();
    const { press, busy } = useWholesalePress();

    /** Says it, with the way back. */
    const said = useCallback((title: string, undo: () => void) => {
        toast.success(title, { duration: LONG_ENOUGH_TO_UNDO, action: { label: t("wholesale.undo"), onClick: undo } });
    }, [t]);

    const cross = useCallback(async (move: CrossedMove, out: boolean): Promise<boolean> => {
        if (!(await press((calls) => calls.cross(move.id, out)))) return false;
        said(t(DID[move.kind][out ? 0 : 1], { no: String(move.list_no ?? ""), amount: formatCount(move.amount) }), () => void press((calls) => calls.cross(move.id, !out)));
        return true;
    }, [press, said, t]);

    const setLevel = useCallback(async (shop: { id: string; name: string; level: ShopLevel }) => {
        const [now, was] = shop.level === "big" ? (["small", "big"] as const) : (["big", "small"] as const);
        if (await press((calls) => calls.markShop(shop.id, now))) said(t(now === "big" ? "wholesale.did.big" : "wholesale.did.small", { name: shop.name }), () => void press((calls) => calls.markShop(shop.id, was)));
    }, [press, said, t]);

    return { cross, setLevel, press, busy, said };
}
