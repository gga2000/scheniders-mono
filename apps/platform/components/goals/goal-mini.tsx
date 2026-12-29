"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Moon } from "lucide-react";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { balooDigits } from "@/app/fonts/baloo";
import { HEADER_ACTION_CLASS } from "@/components/layout/header-action-button";
import { LazyPart, warmPart } from "@/components/layout/lazy-part";
import type { GoalFace } from "@/lib/goals/goal-face";
import { cn, formatCount } from "@/lib/utils";
import { GoalRing } from "./goal-ring";
import { goalScrolledAway, useGoalUi } from "./goal-ui-store";
import { NUMBER_FACE } from "./number-face";
import { useGoalFace } from "./use-goal-face";

const loadGoalPanel = () => import("./goal-panel").then((m) => m.GoalPanel);

/**
 * The goal on every page but Home, which has all of it: a ring in the top bar.
 * The Orders page has the goal in the page itself; the ring is there while that
 * is out of sight.
 */
export function GoalMini() {
    const pathname = usePathname();
    const face = useGoalFace();
    const scrolledAway = useGoalUi(goalScrolledAway);
    const openedFrom = useGoalUi((s) => s.openedFrom);
    const openFrom = useGoalUi((s) => s.openFrom);
    // Once opened it stays, closed, to leave the screen in its own time.
    const [wasOpened, setWasOpened] = useState(false);
    if (openedFrom && !wasOpened) setWasOpened(true);
    // A window opened on one page does not follow to the next.
    useEffect(() => () => openFrom(null), [pathname, openFrom]);
    if (!face || pathname === "/dashboard") return null;

    return (
        <>
            {face.look !== "ask" && (pathname !== "/orders" || scrolledAway) && (
                <TopBarRing face={face} open={openedFrom !== null} onPress={(small) => openFrom({ small, align: "end" })} />
            )}
            {wasOpened && <LazyPart load={loadGoalPanel} when onFail={() => openFrom(null)} props={{ from: openedFrom, onClose: () => openFrom(null) }} />}
        </>
    );
}

function TopBarRing({ face, open, onPress }: { face: GoalFace; open: boolean; onPress: (ring: HTMLButtonElement) => void }) {
    const rests = face.look === "rest";
    const filled = rests ? HILL_TONES.night.sky : face.reached ? HILL_TONES.red.sky : undefined;
    const { value, percent } = face.figure;
    const long = String(value).length + (percent ? 1 : 0);
    return (
        <button
            type="button"
            onClick={(e) => onPress(e.currentTarget)}
            onPointerEnter={() => warmPart(loadGoalPanel)}
            title={face.said}
            aria-label={face.said}
            aria-haspopup="dialog"
            aria-expanded={open}
            data-testid="goal-mini"
            className={cn(HEADER_ACTION_CLASS, balooDigits.variable)}
            style={filled ? { background: filled, borderColor: filled } : undefined}
        >
            {rests ? (
                <Moon className="size-[18px]" style={{ color: HILL_TONES.night.mark }} fill="currentColor" strokeWidth={0} aria-hidden="true" />
            ) : (
                <GoalRing
                    value={face.value} goal={face.goal} size={38}
                    colour={face.reached ? HILL_TONES.red.mark : HILL_TONES.red.sky}
                    track={face.reached ? "#ffffff40" : "var(--card-border)"}
                >
                    <RollingNumber
                        value={value}
                        format={percent ? (n) => `${formatCount(n)}%` : formatCount}
                        className={cn("font-bold leading-none", long > 3 ? "text-[9px]" : long > 2 ? "text-[11px]" : "text-[14px]", face.reached ? "text-white" : "text-foreground", NUMBER_FACE)}
                    />
                </GoalRing>
            )}
        </button>
    );
}
