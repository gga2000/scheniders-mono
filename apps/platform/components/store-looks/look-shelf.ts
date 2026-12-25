"use client";

import { useState } from "react";
import type { LookGroup } from "@/lib/look-shops/plans";
import { looksFor, suitsShop, WALL_GROUPS, type WallLook } from "@/lib/look-shops/wall-looks";

/** Everything, what suits the shop's trade, or one kind of shop. */
export type ShelfFilter = "all" | "suits" | LookGroup;

export interface LookShelf {
    filters: ShelfFilter[];
    filter: ShelfFilter;
    pick: (filter: ShelfFilter) => void;
    /** The looks on show, the ones that suit the shop first. */
    looks: WallLook[];
    suits: (look: WallLook) => boolean;
}

/** The wall's looks for a shop of these trades, and which of them show.
 *  `recommended` leads the wall: the one the first setup picks for it, or the
 *  one its plan opens. */
export function useLookShelf(trades: readonly string[], recommended: string | null): LookShelf {
    const [filter, pick] = useState<ShelfFilter>("all");
    const suits = (look: WallLook) => look.id === recommended || suitsShop(look, trades);
    const inOrder = looksFor(trades, recommended);
    const fitting = inOrder.filter(suits);
    const shown = filter === "suits" ? fitting : filter === "all" ? inOrder : inOrder.filter((look) => look.group === filter);
    return {
        filters: ["all", ...(fitting.length > 0 ? (["suits"] as const) : []), ...WALL_GROUPS],
        filter,
        pick,
        // «يناسب شغلك» is gone once the shop's trades are known to be others.
        looks: shown.length > 0 ? shown : inOrder,
        suits,
    };
}
