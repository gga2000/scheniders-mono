"use client";

import { Loader2, Sunrise } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { useDayBriefStore } from "./day-brief-store";
import { useBriefHours } from "./use-brief-hours";

/** The small sun beside the greeting on Home: brings the morning card back. */
export function DayBriefButton() {
    const { t } = useLanguage();
    const { supportView } = useAuth();
    const started = useBriefHours();
    const asked = useDayBriefStore((s) => s.asked);
    const ask = useDayBriefStore((s) => s.ask);
    if (!started || supportView) return null;

    const Icon = asked ? Loader2 : Sunrise;
    return (
        <button
            type="button"
            onClick={ask}
            disabled={asked}
            title={t("dayBrief.open")}
            aria-label={t("dayBrief.open")}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
        >
            <Icon className={asked ? "h-6 w-6 animate-spin" : "h-6 w-6"} aria-hidden="true" />
        </button>
    );
}
