"use client";

import { PRICE_LIST_LOOKS, type PriceListLook } from "@scheniders/shared";
import type { PriceListSheet } from "@scheniders/sections/price-list";
import { PRICE_LIST_FONTS } from "@scheniders/sections/price-list/fonts";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { PhonePage } from "./phone-page";
import { Scaled } from "./scaled";

const PHONE_WIDTH = 390;
const THUMB = { width: 116, height: 96 };
const SCALE = THUMB.width / PHONE_WIDTH;
/** All a thumb has room for. */
const SHOWN = 4;

interface LookPickerProps {
    sheet: PriceListSheet;
    canEdit: boolean;
    onPick: (look: PriceListLook) => void;
}

/** The three looks, each drawn with the shop's own products. */
export function LookPicker({ sheet, canEdit, onPick }: LookPickerProps) {
    const { t } = useLanguage();
    return (
        <div role="radiogroup" aria-label={t("priceList.look.label")} className="flex gap-3">
            {PRICE_LIST_LOOKS.map((look) => {
                const picked = look === sheet.look;
                return (
                    <button
                        key={look}
                        type="button"
                        role="radio"
                        aria-checked={picked}
                        disabled={!canEdit}
                        onClick={() => onPick(look)}
                        className={cn(
                            "overflow-hidden rounded-2xl border-2 bg-[var(--card-bg)] text-[13px] font-semibold transition-colors",
                            picked ? "border-[#1e1a16] text-foreground dark:border-[#efff00]" : "border-transparent text-muted enabled:hover:border-foreground/25 enabled:hover:text-foreground",
                        )}
                    >
                        <span aria-hidden inert className="block">
                            <Scaled width={PHONE_WIDTH} height={THUMB.height / SCALE} scale={SCALE}>
                                <PhonePage {...sheet} look={look} fontClass={PRICE_LIST_FONTS[look]} entries={sheet.entries.slice(0, SHOWN)} />
                            </Scaled>
                        </span>
                        <span className="block py-1.5">{t(`priceList.look.${look}`)}</span>
                    </button>
                );
            })}
        </div>
    );
}
