"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { PaperStrips } from "./paper-strips";

interface WinCardProps {
    colour: string;
    /** The hill it ends in: the card's own bottom edge, so no line of sky shows under the hill. */
    ground?: string;
    onClose: () => void;
    className?: string;
    /** No paper strips: good to know, but nothing was beaten. */
    calm?: boolean;
    children: ReactNode;
}

/** What every win stands on: one flat colour, its paper strips, and a way to close it. */
export function WinCard({ colour, ground = colour, onClose, className, calm = false, children }: WinCardProps) {
    const { t } = useLanguage();
    return (
        <div className={cn("relative text-white", balooArabic.variable, balooDigits.variable)}>
            {!calm && <PaperStrips />}
            <div className={cn("relative overflow-hidden rounded-[28px] shadow-[0_24px_60px_-20px_rgba(29,23,21,0.55)]", className)} style={{ background: `linear-gradient(to top, ${ground} 12px, ${colour} 12px)` }}>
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
