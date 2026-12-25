"use client";

import type { ReactNode } from "react";
import "./goal-ring.css";

interface GoalRingProps {
    value: number;
    goal: number;
    /** Across, in px. */
    size: number;
    colour: string;
    track: string;
    /** Starts the arc here and lets it run to the value: for a moment, not for a page opened daily. */
    from?: number;
    children?: ReactNode;
}

const R = 44;

/** A goal as a ring that fills. It moves only when the number does. */
export function GoalRing({ value, goal, size, colour, track, from, children }: GoalRingProps) {
    const part = (n: number) => 1 - Math.min(1, n / goal);
    return (
        <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
                <circle cx="50" cy="50" r={R} fill="none" stroke={track} strokeWidth="10" />
                <circle
                    cx="50" cy="50" r={R} fill="none" stroke={colour} strokeWidth="10" strokeLinecap="round"
                    pathLength={1}
                    className={from === undefined ? undefined : "goal-ring-close"}
                    // Inline: the app's own transition rule on every element would drop the offset.
                    style={{
                        strokeDasharray: "1 2",
                        strokeDashoffset: part(value),
                        // A round end draws a dot even at nothing.
                        opacity: value > 0 ? 1 : 0,
                        transition: "stroke-dashoffset var(--motion-roll) var(--motion-ease-out), stroke var(--motion-slow) linear",
                        ...(from === undefined ? {} : { "--goal-ring-from": part(from) }),
                    }}
                />
            </svg>
            <div className="relative grid justify-items-center text-center">{children}</div>
        </div>
    );
}
