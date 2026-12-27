"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";

/** To the look before this one on the wall and the one after it, round and round. */
export function LookTurn({ look, looks, onTurn }: { look: WallLook; looks: readonly WallLook[]; onTurn: (look: WallLook) => void }) {
    const { t } = useLanguage();
    const here = looks.findIndex((l) => l.id === look.id);
    if (looks.length < 2) return null;
    // A look opened by its address may not be among those the wall shows: the wall's first comes next.
    const before = looks[(here > 0 ? here : looks.length) - 1];
    const after = looks[(here + 1) % looks.length];
    return (
        <div className="flex gap-2">
            <button type="button" aria-label={t("looks.prev")} title={t("looks.prev")} onClick={() => onTurn(before)} className="looks-pill">
                <ChevronLeft className="size-5 rtl:-scale-x-100" aria-hidden="true" />
            </button>
            <button type="button" aria-label={t("looks.next")} title={t("looks.next")} onClick={() => onTurn(after)} className="looks-pill">
                <ChevronRight className="size-5 rtl:-scale-x-100" aria-hidden="true" />
            </button>
        </div>
    );
}
