"use client";

import type { WallLook } from "@/lib/look-shops/wall-looks";
import { LookCard, type LookTag } from "./look-card";
import type { LookShelf } from "./look-shelf";

/** The wall itself: the shelf's looks, side by side. */
export function LookGrid({ shelf, tagOf, isLocked, onOpen, onNear }: {
    shelf: LookShelf;
    /** What a look is to this shop, or null for the shelf's own mark. */
    tagOf: (look: WallLook) => LookTag | null;
    isLocked: (look: WallLook) => boolean;
    onOpen: (look: WallLook) => void;
    /** A pointer came over the wall: a good moment to fetch what a look opens in. */
    onNear: () => void;
}) {
    return (
        <ul key={shelf.filter} onPointerEnter={onNear} className="looks-grid motion-page-in">
            {shelf.looks.map((look) => (
                <li key={look.id}>
                    <LookCard look={look} tag={tagOf(look) ?? (shelf.suits(look) ? "suits" : null)} locked={isLocked(look)} onOpen={onOpen} />
                </li>
            ))}
        </ul>
    );
}
