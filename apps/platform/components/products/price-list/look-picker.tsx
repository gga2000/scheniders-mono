"use client";

import { useState } from "react";
import type { PriceListLook } from "@scheniders/shared";
import type { PriceListSheet } from "@scheniders/sections/price-list";
import { useLanguage } from "@/hooks/use-language";
import { PRICE_LIST_MOODS } from "@/lib/price-list-moods";
import { cn } from "@/lib/utils";
import { LookDrawing } from "./look-drawing";
import { LookGallery } from "./look-gallery";

const THUMB = { width: 104, height: 86 };
const LOOKS = PRICE_LIST_MOODS.flatMap(({ looks }) => looks);

/** Keeps the picked look in the middle of the row. Only the row moves: on a narrow screen it sits far down the page. */
const showPicked = (tile: HTMLElement | null) => {
    const row = tile?.parentElement;
    if (tile && row) row.scrollLeft = tile.offsetLeft - row.offsetLeft - (row.clientWidth - tile.offsetWidth) / 2;
};

interface LookPickerProps {
    sheet: PriceListSheet;
    canEdit: boolean;
    onPick: (look: PriceListLook) => void;
}

/** The looks in a row, each drawn with the shop's own products, and a door to see them large. */
export function LookPicker({ sheet, canEdit, onPick }: LookPickerProps) {
    const { t } = useLanguage();
    const [gallery, setGallery] = useState(false);
    return (
        <div className="flex min-w-0 items-stretch gap-3">
            <div role="radiogroup" aria-label={t("priceList.look.label")} className="flex min-w-0 flex-1 gap-2.5 overflow-x-auto [scrollbar-width:none]">
                {LOOKS.map((look) => {
                    const picked = look === sheet.look;
                    return (
                        <button
                            key={look}
                            ref={picked ? showPicked : undefined}
                            type="button"
                            role="radio"
                            aria-checked={picked}
                            disabled={!canEdit}
                            onClick={() => onPick(look)}
                            className={cn(
                                "shrink-0 overflow-hidden rounded-2xl border-2 bg-[var(--card-bg)] text-[13px] font-semibold transition-colors",
                                picked ? "border-[#1e1a16] text-foreground dark:border-[#efff00]" : "border-transparent text-muted enabled:hover:border-foreground/25 enabled:hover:text-foreground",
                            )}
                        >
                            <LookDrawing sheet={sheet} look={look} {...THUMB} />
                            <span className="block py-1.5">{t(`priceList.look.${look}`)}</span>
                        </button>
                    );
                })}
            </div>
            {canEdit && (
                <button
                    type="button"
                    onClick={() => setGallery(true)}
                    className="flex w-[104px] shrink-0 flex-col items-center justify-center rounded-2xl bg-[#1e1a16] text-[13px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-primary dark:text-primary-foreground"
                >
                    <span className="text-[40px] font-extrabold leading-none tabular-nums">{LOOKS.length}</span>
                    <span className="mt-2">{t("priceList.looks.all")}</span>
                </button>
            )}
            {gallery && <LookGallery sheet={sheet} onPick={onPick} onClose={() => setGallery(false)} />}
        </div>
    );
}
