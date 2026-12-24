"use client";

import { Loader2 } from "lucide-react";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { DISPLAY } from "../intro/intro-parts";

export interface DailyAction {
    label: string;
    onClick: () => void;
    busy?: boolean;
}

/** The card's one red button and the quiet way out beside it. */
export function DailyButtons({ main, quiet }: { main: DailyAction; quiet?: DailyAction }) {
    const dir = useTextDir();
    return (
        <div className="flex items-center gap-2">
            <div className="relative">
                <span aria-hidden="true" className="fr-breathe absolute -inset-2 rounded-full bg-[#E5243B]/40 blur-xl" />
                <button
                    type="button"
                    onClick={main.onClick}
                    disabled={main.busy}
                    data-testid="daily-main"
                    className="relative inline-flex h-14 min-w-[150px] items-center justify-center gap-2.5 overflow-hidden rounded-full! bg-[#E5243B] px-9 text-lg font-extrabold text-white shadow-[0_24px_60px_-18px_rgba(229,36,59,0.9),inset_0_1px_0_rgba(255,255,255,0.35)] transition hover:scale-[1.03] hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-default disabled:hover:scale-100"
                >
                    <span aria-hidden="true" className="fr-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                    {main.busy && <Loader2 className="relative h-5 w-5 animate-spin" aria-hidden="true" />}
                    <span dir={dir} className={cn("relative", DISPLAY)}>{main.label}</span>
                </button>
            </div>
            {quiet && (
                <button
                    type="button"
                    onClick={quiet.onClick}
                    data-testid="daily-quiet"
                    className="h-14 rounded-full! px-6 text-base font-semibold text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                    <span dir={dir}>{quiet.label}</span>
                </button>
            )}
        </div>
    );
}
