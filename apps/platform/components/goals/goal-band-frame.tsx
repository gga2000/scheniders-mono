"use client";

import type { ReactNode, Ref } from "react";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useTextDir } from "@/hooks/use-language";
import type { GoalSpan } from "@/lib/goals/goal-top";
import { cn } from "@/lib/utils";
import { GoalBandHead, type GoalBandHeadProps } from "./goal-band-head";
import { NUMBER_FACE } from "./number-face";

interface GoalBandFrameProps extends GoalBandHeadProps {
    ref?: Ref<HTMLElement>;
    span: GoalSpan;
    /** What the band is, for screen readers. */
    label: string;
    /** The colour it stands on: the sky of its hill. */
    sky: string;
    title: ReactNode;
    line: ReactNode;
    /** Across from the words: the ring, or the goals to pick from. */
    side: ReactNode;
    testId: string;
    /** The hill it ends in. */
    children: ReactNode;
}

/** What the day's band and the month's share, to the pixel: going from one to the other moves nothing on Home. */
export function GoalBandFrame({ ref, span, label, sky, title, line, side, testId, children, ...head }: GoalBandFrameProps) {
    const dir = useTextDir();
    return (
        <section
            ref={ref}
            data-testid={testId}
            aria-label={label}
            className={cn("@container relative h-[355px] overflow-hidden rounded-3xl text-white", balooArabic.variable, balooDigits.variable)}
            style={{ background: sky }}
        >
            <div className="relative z-10 flex items-start justify-between gap-8 px-8 pt-6">
                <div className="min-w-0 text-left">
                    <GoalBandHead span={span} {...head} />
                    <h2 dir={dir} className={cn("mt-1 text-[clamp(34px,3.4vw,52px)] font-bold leading-[1.15]", NUMBER_FACE)}>{title}</h2>
                    <p dir={dir} className="mt-1 text-[15px] font-medium">{line}</p>
                </div>
                {side}
            </div>
            {children}
        </section>
    );
}
