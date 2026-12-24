"use client";

import { ChevronRight } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { DailyView } from "@/lib/merchant-guide/daily";
import { DailyChain } from "./daily-chain";
import { dailyStepName } from "./daily-words";

/** Today's step at the top of «دليلك»; opens its card. Gone once all seven are done. */
export function DailyStrip({ view, onOpen }: { view: DailyView; onOpen: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    if (!view.next) return null;
    return (
        <button
            type="button"
            onClick={onOpen}
            data-testid="daily-strip"
            className="grid gap-2.5 rounded-xl bg-[#ffd29a]/10 p-3 text-left ring-1 ring-inset ring-[#ffd29a]/25 transition-colors hover:bg-[#ffd29a]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd29a]"
        >
            <DailyChain steps={view.steps} next={view.next} size="small" />
            <span className="flex items-center gap-2">
                <span dir={dir} className="flex-1 text-sm font-bold text-[#ffd29a]">
                    {view.doneToday
                        ? t("guide.day.tomorrow", { step: dailyStepName(t, view.next) })
                        : `${t("guide.day.label")}: ${dailyStepName(t, view.next)}`}
                </span>
                <ChevronRight className="h-4 w-4 text-[#ffd29a]/70" aria-hidden="true" />
            </span>
        </button>
    );
}
