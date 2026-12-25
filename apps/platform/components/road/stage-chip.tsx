"use client";

import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { StageDrawing } from "./stage-drawing";

/**
 * What the shop has become, beside its owner's name on Home: its drawing, its
 * stage and the way left to the next. It says as much as its place has room for
 * (`@container/room`), and is smaller where the greeting leaves it no place of
 * its own (`@container/head`).
 */
export function StageChip({ stage, next, onOpen }: {
    stage: number;
    next: { stage: number; left: number } | null;
    onOpen: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <button
            type="button"
            onClick={onOpen}
            title={t("road.title")}
            aria-label={`${t("road.title")}: ${t(`road.stage.${stage}`)}`}
            data-testid="stage-chip"
            className={cn(
                "flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full bg-[#6a2a35] text-left text-white hover:bg-[#7a3340] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36]",
                "@min-[600px]/head:h-[52px] @min-[600px]/head:min-w-[52px]",
                balooArabic.variable, balooDigits.variable,
            )}
        >
            <svg viewBox="-10 -34 280 314" aria-hidden="true" className="h-7 w-6 shrink-0 overflow-visible @min-[150px]/room:ml-2.5 @min-[600px]/head:h-10 @min-[600px]/head:w-9 @min-[600px]/head:@min-[150px]/room:ml-3.5">
                <StageDrawing stage={stage} />
            </svg>
            <span dir={dir} className="ml-2 mr-4 hidden whitespace-nowrap @min-[150px]/room:block @min-[600px]/head:ml-3 @min-[600px]/head:mr-6">
                <span className={cn("block text-[17px] font-bold leading-none text-[#ffd29a] @min-[600px]/head:text-[20px]", NUMBER_FACE)}>{t(`road.stage.${stage}`)}</span>
                {next && <span className="mt-0.5 hidden text-[12px] font-medium leading-none @min-[600px]/head:@min-[245px]/room:block">{t("road.next", { count: next.left, stage: t(`road.stage.${next.stage}`) })}</span>}
            </span>
        </button>
    );
}
