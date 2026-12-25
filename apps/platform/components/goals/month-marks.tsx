"use client";

import { daysInMonth } from "@/lib/goals/month-run";

/** The 10th, the 20th and the last day, small, along the foot of a month's hill: under its line even in a month that has hardly begun to climb. */
export function MonthMarks({ today }: { today: string }) {
    const last = daysInMonth(today);
    return (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-1 text-[13px] font-semibold leading-none tabular-nums">
            {[10, 20].map((day) => (
                <span key={day} className="absolute bottom-0 -translate-x-1/2" style={{ left: `${(day / last) * 100}%` }}>{day}</span>
            ))}
            <span className="absolute bottom-0 right-4">{last}</span>
        </div>
    );
}
