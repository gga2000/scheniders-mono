// =====================================================================
// The looks on the wall
// =====================================================================
// What the wall of looks needs to know of each look, in the order it shows
// them. The looks themselves are every page of every store, far too much for
// a browser, so the wall reads a short list that look-shops.test.ts writes
// from them (looks.json) and the colours scripts/look-pictures.mjs found in
// their pictures (grounds.json).
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import type { BusinessTypeId } from "@/lib/business-types";
import type { OrderingWay } from "@/lib/look-switch/ordering";
import grounds from "./grounds.json";
import looks from "./looks.json";
import type { LookGroup } from "./plans";

/** A look as looks.json has it. */
export interface ListedLook {
    id: string;
    name_i18n: I18nString;
    /** The kind of shop it was drawn for, in two or three words. */
    made_for_i18n: I18nString;
    description_i18n: I18nString;
    group: LookGroup;
    suits: BusinessTypeId[];
    orders: OrderingWay;
    /** The ones on its buttons and marks, which a merchant can swap for their own. */
    colors: string[];
    /** The path of a product in its preview shop. */
    product_path: string;
}

export interface WallLook extends ListedLook {
    /** The colour most of its first screen has: it holds the picture's place
     *  and stands behind the look when it is opened. */
    ground: string;
    /** Its home page's first screen, on a phone. */
    picture: string;
    /** The same picture, further down the page. */
    long_picture: string;
    /** Its first screen on a computer. */
    wide_picture: string;
}

const GROUNDS: Readonly<Record<string, string>> = grounds;

export const WALL_LOOKS: readonly WallLook[] = (looks as ListedLook[]).map((look) => ({
    ...look,
    ground: GROUNDS[look.id] ?? "#f5efe4",
    picture: `/looks/${look.id}-top.webp`,
    long_picture: `/looks/${look.id}.webp`,
    wide_picture: `/looks/${look.id}-wide.webp`,
}));

/** The groups that have looks, in the wall's order. */
export const WALL_GROUPS: readonly LookGroup[] = [...new Set(WALL_LOOKS.map((look) => look.group))];

const BY_ID: ReadonlyMap<string, WallLook> = new Map(WALL_LOOKS.map((look) => [look.id, look]));

export function wallLook(id: string | null | undefined): WallLook | null {
    return (id && BY_ID.get(id)) || null;
}

/** Whether a look was drawn for one of a shop's trades. */
export const suitsShop = (look: WallLook, trades: readonly string[]) => look.suits.some((trade) => trades.includes(trade));

/** Every look, in the order a shop of these trades wants to see them: the
 *  recommended one, then those that suit it, then the rest. */
export function looksFor(trades: readonly string[], recommended: string | null = null): WallLook[] {
    const place = (look: WallLook) => (look.id === recommended ? 0 : suitsShop(look, trades) ? 1 : 2);
    return [...WALL_LOOKS].sort((a, b) => place(a) - place(b));
}
