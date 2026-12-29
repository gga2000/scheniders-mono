"use client";

import { Check } from "lucide-react";
import type { PriceListLook } from "@scheniders/shared";
import type { PriceListSheet } from "@scheniders/sections/price-list";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { PRICE_LIST_MOODS } from "@/lib/price-list-moods";
import { cn } from "@/lib/utils";
import { LookDrawing } from "./look-drawing";

const TILE = { width: 232, height: 296 };

interface LookGalleryProps {
    sheet: PriceListSheet;
    onPick: (look: PriceListLook) => void;
    onClose: () => void;
}

/** Every look side by side, large enough to judge, each with the kinds of shop it suits. */
export function LookGallery({ sheet, onPick, onClose }: LookGalleryProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent flush className="md:max-w-[1068px]" data-testid="price-list-looks">
                <div className="isolate">
                    <DialogHeader className="sticky top-0 z-10 mb-0 bg-[var(--card-bg)] px-6 pb-4 pt-6 dark:bg-[#1a1a1a]">
                        <DialogTitle dir={dir} className="text-left text-2xl font-black tracking-[-0.02em]">{t("priceList.looks.title")}</DialogTitle>
                        <DialogDescription dir={dir} className="text-left text-sm text-muted">{t("priceList.looks.sub")}</DialogDescription>
                    </DialogHeader>
                    <div role="radiogroup" aria-label={t("priceList.look.label")} className="space-y-8 px-6 pb-8 pt-2">
                        {PRICE_LIST_MOODS.map(({ mood, looks }) => (
                            <section key={mood}>
                                <h3 dir={dir} className="mb-3 text-left text-[17px] font-extrabold text-foreground">{t(`priceList.mood.${mood}`)}</h3>
                                <div className="grid grid-cols-[repeat(auto-fill,236px)] gap-x-5 gap-y-6">
                                    {looks.map((look) => {
                                        const picked = look === sheet.look;
                                        return (
                                            <button
                                                key={look}
                                                type="button"
                                                role="radio"
                                                aria-checked={picked}
                                                onClick={() => {
                                                    onPick(look);
                                                    onClose();
                                                }}
                                                className="group block text-left"
                                            >
                                                <span
                                                    className={cn(
                                                        "relative block overflow-hidden rounded-[20px] border-2 transition-[border-color,box-shadow]",
                                                        picked
                                                            ? "border-[#1e1a16] dark:border-[#efff00]"
                                                            : "border-[var(--card-border)] group-hover:border-foreground/40 group-hover:shadow-lg",
                                                    )}
                                                >
                                                    <LookDrawing sheet={sheet} look={look} {...TILE} />
                                                    {picked && (
                                                        <span className="absolute bottom-2.5 right-2.5 grid h-8 w-8 place-items-center rounded-full bg-[#1e1a16] text-white dark:bg-[#efff00] dark:text-black">
                                                            <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                                                        </span>
                                                    )}
                                                </span>
                                                <span dir={dir} className="mt-2.5 block text-left text-[15px] font-bold text-foreground">{t(`priceList.look.${look}`)}</span>
                                                <span dir={dir} className="mt-0.5 block text-left text-[13px] leading-snug text-muted">{t(`priceList.suits.${look}`)}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </section>
                        ))}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
