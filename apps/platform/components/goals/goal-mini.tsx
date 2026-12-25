"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { balooDigits } from "@/app/fonts/baloo";
import { HEADER_ACTION_CLASS } from "@/components/layout/header-action-button";
import { useLanguage } from "@/hooks/use-language";
import { useShopDay } from "@/hooks/use-shop-day";
import { isResting } from "@/lib/goals/shop-day";
import { cn } from "@/lib/utils";
import { GoalRing } from "./goal-ring";
import { NUMBER_FACE } from "./number-face";

/** Today's goal as a small ring in the top bar of every page but Home, which has it in full. */
export function GoalMini() {
    const { t } = useLanguage();
    const pathname = usePathname();
    const { data: day } = useShopDay();
    if (!day || day.goal === null || isResting(day) || pathname === "/dashboard") return null;
    const said = t("goals.mini", { orders: day.orders, goal: day.goal });
    const reached = day.orders >= day.goal;
    return (
        <Link
            href="/dashboard"
            title={said}
            aria-label={said}
            data-testid="goal-mini"
            className={cn(HEADER_ACTION_CLASS, balooDigits.variable)}
            style={reached ? { background: HILL_TONES.red.sky, borderColor: HILL_TONES.red.sky } : undefined}
        >
            <GoalRing
                value={day.orders} goal={day.goal} size={38}
                colour={reached ? HILL_TONES.red.mark : HILL_TONES.red.sky}
                track={reached ? "#ffffff40" : "var(--card-border)"}
            >
                <RollingNumber
                    value={day.orders}
                    className={cn("font-bold leading-none", day.orders > 99 ? "text-[11px]" : "text-[14px]", reached ? "text-white" : "text-foreground", NUMBER_FACE)}
                />
            </GoalRing>
        </Link>
    );
}
