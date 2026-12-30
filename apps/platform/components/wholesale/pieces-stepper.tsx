"use client";

import { DOZEN, splitDozens } from "@scheniders/shared/wholesale";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { Stepper } from "./stepper";

/** How many, the way it is counted here: dozens in one hand, loose pieces in the other. */
export function PiecesStepper({ name, value, most, onChange, className }: { name: string; value: number; most: number; onChange: (pieces: number) => void; className?: string }) {
    const { t } = useLanguage();
    const { dozens, pieces } = splitDozens(value);
    return (
        <div className={cn("flex gap-2", className)}>
            <Stepper
                className="h-[50px] w-[132px] max-md:w-28" value={dozens} unit={t("wholesale.unit.dozen")} on={dozens > 0}
                lessLabel={t("wholesale.unit.dozenLess", { name })} moreLabel={t("wholesale.unit.dozenMore", { name })}
                onLess={dozens ? () => onChange(value - DOZEN) : null} onMore={value + DOZEN <= most ? () => onChange(value + DOZEN) : null}
            />
            <Stepper
                className="h-[50px] w-[132px] max-md:w-28" value={pieces} unit={t("wholesale.unit.piece")} on={pieces > 0}
                lessLabel={t("wholesale.unit.pieceLess", { name })} moreLabel={t("wholesale.unit.pieceMore", { name })}
                onLess={value ? () => onChange(value - 1) : null} onMore={value < most ? () => onChange(value + 1) : null}
            />
        </div>
    );
}
