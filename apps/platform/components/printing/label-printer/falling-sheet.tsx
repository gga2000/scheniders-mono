"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { feedLabel, restOf } from "./feed-label";
import { PaperLabel, type BoxLabel } from "./paper-label";
import type { Sheet } from "./print-out";

/** One label on its way from the slot to the pile, where it stays. */
export function FallingSheet({ sheet, label, held, onOff, onDown }: {
    sheet: Sheet;
    label: BoxLabel;
    /** Stops in the slot until this turns false. */
    held: boolean;
    /** It has come off the paper; it lies on the pile. */
    onOff: () => void;
    onDown: () => void;
}) {
    const paper = useRef<HTMLDivElement>(null);
    const printed = useRef<HTMLDivElement>(null);
    const feed = useRef<ReturnType<typeof feedLabel> | null>(null);

    const start = useEffectEvent(() => {
        if (!paper.current || !printed.current) return;
        feed.current = feedLabel(paper.current, printed.current, { nth: sheet.nth, pace: sheet.pace, held, onOff, onDown });
        return feed.current.stop;
    });
    useLayoutEffect(() => start(), []);
    useEffect(() => {
        if (!held) feed.current?.release();
    }, [held]);

    const rest = restOf(sheet.nth);
    return (
        <div ref={paper} className="absolute inset-0" style={{ transform: rest.paper }}>
            <PaperLabel ref={printed} label={label} style={{ transform: rest.label, background: rest.shade }} />
        </div>
    );
}
