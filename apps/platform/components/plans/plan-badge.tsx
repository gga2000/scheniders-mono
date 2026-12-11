"use client";

import { Lock } from "lucide-react";
import type { FeaturePlan } from "@scheniders/shared/plan-features";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";

/**
 * The plan a locked tool needs, as a small pill: «باقة الفريق» or «باقة
 * الأعمال». Google Play's copy of the app names no plan: a lock alone.
 */
export function PlanBadge({ plan, className }: { plan: FeaturePlan; className?: string }) {
    const { t } = useLanguage();
    const playApp = usePlayApp();
    return (
        <span
            data-testid="plan-badge"
            className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                plan === "professional"
                    ? "border-purple-300 text-purple-800 dark:border-purple-700 dark:text-purple-200"
                    : "border-emerald-300 text-emerald-800 dark:border-emerald-700 dark:text-emerald-200",
                className,
            )}
        >
            <Lock className="h-3 w-3" aria-hidden="true" />
            {!playApp && plan !== "starter" && t(`gate.badge.${plan}`)}
        </span>
    );
}
