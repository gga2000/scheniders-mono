"use client";

import { useEffect, useRef, type Ref } from "react";
import { FERMI_MARK_PATH, FERMI_NAME_PATH } from "@/components/layout/fermi-logo";

const BLINK_MS = 240;

/** The printer itself. Its light blinks while it works and stays on once everything is out. */
export function PrinterMachine({ working, ref }: { working: boolean; ref: Ref<HTMLDivElement> }) {
    const light = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        if (!working || !light.current) return;
        const blink = light.current.animate({ opacity: [1, 0.25] }, { duration: BLINK_MS, direction: "alternate", iterations: Infinity });
        return () => blink.cancel();
    }, [working]);

    return (
        <div ref={ref} className="relative h-full w-full rounded-t-[3em] rounded-b-[1.4em] bg-[#1d1715]">
            <svg viewBox="0 0 327.27 100" className="absolute left-[3em] top-[2.5em] h-[3.6em]" fill="#fff">
                <path d={FERMI_MARK_PATH} />
                <path d={FERMI_NAME_PATH} />
            </svg>
            <span ref={light} className="absolute right-[3.2em] top-[3.6em] size-[1.4em] rounded-full bg-[#ffd29a]" />
            <span className="absolute inset-x-[3.2em] bottom-[0.7em] h-[0.9em] rounded-full bg-black" />
        </div>
    );
}
