"use client";

import { useEffect } from "react";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { useHeadroom } from "@/hooks/use-headroom";
import type { GoalFace, GoalQuestion } from "@/lib/goals/goal-face";
import { cn } from "@/lib/utils";
import { useOrderStore } from "@/store/use-order-store";
import { GoalFloat } from "./goal-float";
import { GoalPill } from "./goal-pill";
import { goalScrolledAway, useGoalUi } from "./goal-ui-store";
import { useGoalFace } from "./use-goal-face";

/** The top bar lies over the top of the page while it shows, so many px of it. */
const BAR_HEIGHT = 86;
/** What stays clear beside the pill in the title row. The slim bar has gaps of its own. */
const GAP = 16;
/** Narrower than this there is no room for the ring either: the top bar has it then. */
const FITS = 56;

/** The goal on the Orders page: in the page itself, and over it once that has scrolled away with the top bar. */
export function OrdersGoal({ folded }: { folded: boolean }) {
    const face = useGoalFace();
    return face && <StandingGoal face={face} folded={folded} />;
}

function StandingGoal({ face, folded }: { face: GoalFace | GoalQuestion; folded: boolean }) {
    const [place, { width }] = useElementSize<HTMLDivElement>();
    const { hidden: barHidden } = useHeadroom();
    const { markPagePill, dropPagePill, openedFrom, openFrom } = useGoalUi();
    const scrolledAway = useGoalUi(goalScrolledAway);
    const inTable = useOrderStore((s) => s.viewMode === "table");
    const gap = folded ? 0 : GAP;
    const fits = width - gap >= FITS;
    const open = openedFrom !== null;

    useEffect(() => {
        const here = place.current;
        if (!here) return;
        const inSight = (seen: IntersectionObserverEntry) => seen.isIntersecting && seen.boundingClientRect.width >= gap + FITS;
        const watch = new IntersectionObserver(([seen]) => markPagePill(here, inSight(seen)), {
            rootMargin: barHidden ? "0px" : `-${BAR_HEIGHT}px 0px 0px 0px`,
            threshold: 0.5,
        });
        watch.observe(here);
        return () => watch.disconnect();
    }, [place, gap, fits, barHidden, markPagePill]);

    useEffect(() => {
        const here = place.current;
        return () => {
            if (here) dropPagePill(here);
        };
    }, [place, dropPagePill]);

    return (
        <>
            {/* It grows into what its neighbours leave, and never takes from them. A little higher than its row, it lies over the edges. */}
            <div ref={place} className={cn("relative min-w-0 flex-1", folded ? "h-[46px] max-w-[290px] max-xl:hidden" : "-my-1 h-14 max-w-[381px]")}>
                {fits && (
                    <GoalPill
                        face={face} size={folded ? "small" : "row"} width={width - gap} open={open}
                        onPress={(small) => openFrom({ small, align: "end" })}
                        className="absolute inset-y-0 right-0 animate-pop-in"
                    />
                )}
            </div>
            <GoalFloat face={face} shown={scrolledAway && barHidden} corner={inTable} open={open} onOpen={openFrom} />
        </>
    );
}
