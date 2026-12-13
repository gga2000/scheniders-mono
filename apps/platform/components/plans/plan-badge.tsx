"use client";

import { Lock } from "lucide-react";
import type { FeaturePlan } from "@scheniders/shared/plan-features";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";

/**
 * The plan a locked tool needs, as a small ink pill with the sidebar's accent
 * (Ali, 2026-12-11): «باقة الفريق», or «باقة الأعمال» in lilac. On the ink
 * panel it is an outline in the same colour. Google Play's copy of the app
 * names no plan: a lock alone.
 */
export function PlanBadge({ plan, onInk = false, className }: { plan: FeaturePlan; onInk?: boolean; className?: string }) {
    const { t } = useLanguage();
    const playApp = usePlayApp();
    const business = plan === "professional";
    return (
        <span
            data-testid="plan-badge"
            className={cn(
                "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap",
                business ? "text-[#E4C1F9]" : "text-(--nav-accent)",
                onInk ? (business ? "border border-[#E4C1F9]" : "border border-(--nav-accent)") : "bg-(--ink)",
                className,
            )}
        >
            <Lock className="h-3 w-3" aria-hidden="true" />
            {!playApp && plan !== "starter" && t(`gate.badge.${plan}`)}
        </span>
    );
}
