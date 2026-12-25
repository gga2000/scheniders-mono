"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { PaperStrips } from "./paper-strips";

/** What every win stands on: one flat colour, its paper strips, and a way to close it. */
export function WinCard({ colour, onClose, className, children }: { colour: string; onClose: () => void; className?: string; children: ReactNode }) {
    const { t } = useLanguage();
    return (
        <div className={cn("relative text-white", balooArabic.variable, balooDigits.variable)}>
            <PaperStrips />
            <div className={cn("relative overflow-hidden rounded-[28px] shadow-[0_24px_60px_-20px_rgba(29,23,21,0.55)]", className)} style={{ background: colour }}>
                {children}
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("wins.close")}
                    className="absolute right-3 top-3 z-20 grid size-9 place-items-center rounded-full bg-black/15 text-white hover:bg-black/30 focus-visible:outline-2 focus-visible:outline-white"
                >
                    <X className="size-4" aria-hidden="true" />
                </button>
            </div>
        </div>
    );
}
