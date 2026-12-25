"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref, type RefObject } from "react";
import { balooArabic, balooDigits, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { EASE_MOVE, MOTION, springEasing } from "@scheniders/ui/motion";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { FallingSheet } from "./falling-sheet";
import { POSE_COUNT } from "./feed-label";
import type { BoxLabel } from "./paper-label";
import { nextSheet, type Sheet } from "./print-out";
import { PrinterMachine } from "./printer-machine";

/** The first label starts once the printer has come down into the picture. */
const FIRST_MS = 420;
/** All of them out: long enough to read that they are ready. */
const READY_MS = 800;
/** Whatever happens to the drawing, the window it covers is not kept longer than this. */
const LONGEST_END_MS = 3500;

export interface PrinterEnd {
    /** Settles once the run's last label is down and that has been read; at once when nobody sees it. */
    end: () => Promise<void>;
}

/**
 * The run's labels coming out of a printer while the real file is being made.
 * It covers the window that asked for it, from the pressed button outwards.
 * Everything in it is sized in em: a tenth of the pixels it was drawn in.
 */
export function PrinterScene({ ref, labels, here, packed, progress, from }: {
    ref?: Ref<PrinterEnd>;
    /** Every label in the file, in its order. Empty until the run is settled. */
    labels: readonly BoxLabel[];
    /** The file has reached the browser. */
    here: boolean;
    packed: boolean;
    /** What the run is doing once the labels are out. */
    progress: { text: string; share: number } | null;
    from: RefObject<HTMLElement | null>;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const scene = useRef<HTMLDivElement>(null);
    const machine = useRef<HTMLDivElement>(null);
    const [sheets, setSheets] = useState<readonly Sheet[]>([]);
    const [landed, setLanded] = useState(0);
    const total = labels.length;
    const last = sheets.at(-1);
    const out = total > 0 && landed === total;

    const read = useRef(false);
    const settle = useRef<(() => void) | null>(null);
    useEffect(() => {
        if (!out) return;
        const timer = window.setTimeout(() => {
            read.current = true;
            settle.current?.();
        }, READY_MS);
        return () => window.clearTimeout(timer);
    }, [out]);
    useEffect(() => () => settle.current?.(), []);
    useImperativeHandle(ref, () => ({
        end: () =>
            new Promise<void>((resolve) => {
                if (total === 0 || read.current || document.hidden) return resolve();
                settle.current = resolve;
                window.setTimeout(resolve, LONGEST_END_MS);
            }),
    }), [total]);

    useLayoutEffect(() => {
        if (!scene.current || !machine.current) return;
        const window = scene.current.getBoundingClientRect();
        const button = (from.current ?? scene.current).getBoundingClientRect();
        const at = { x: button.left + button.width / 2 - window.left, y: button.top + button.height / 2 - window.top };
        const reach = Math.hypot(Math.max(at.x, window.width - at.x), Math.max(at.y, window.height - at.y));
        const spot = `${Math.round(at.x)}px ${Math.round(at.y)}px`;
        const running = [
            scene.current.animate({ clipPath: [`circle(0px at ${spot})`, `circle(${Math.ceil(reach)}px at ${spot})`] }, { duration: MOTION.spread * 1000, easing: `cubic-bezier(${EASE_MOVE.join(", ")})` }),
            machine.current.animate({ transform: ["translateY(-170%)", "none"] }, { duration: MOTION.spread * 1000, delay: 160, easing: springEasing(), fill: "backwards" }),
        ];
        return () => running.forEach((animation) => animation.cancel());
    }, [from]);

    const feed = useEffectEvent(() => {
        const next = nextSheet(last, total, here);
        if (next) setSheets((now) => [...now, next]);
    });
    // The next label follows at its pace; the last waits in the slot, so nothing follows it.
    useEffect(() => {
        if (total === 0) return;
        const timer = window.setTimeout(() => feed(), last ? last.pace : FIRST_MS);
        return () => window.clearTimeout(timer);
    }, [total, last]);

    // The printer gives as a label comes off, unless they flow.
    const kick = (pace: number) => {
        if (pace > 300) machine.current?.animate({ transform: ["none", "translateY(-2.5%)", "none"] }, { duration: MOTION.base * 1000, easing: "ease-out" });
    };
    const onDown = (sheet: Sheet) => {
        setLanded(sheet.index + 1);
        // It covers the one that lay the same way before it.
        setSheets((now) => now.filter(({ nth }) => nth > sheet.nth - POSE_COUNT));
    };

    return (
        <div ref={scene} data-label-printer="" className={cn(balooArabic.variable, balooDigits.variable, "absolute inset-0 z-10 overflow-hidden bg-[#d91f36] text-white [container-type:size]")}>
            <div className="absolute inset-0 flex flex-col pb-[env(safe-area-inset-bottom)] text-[length:min(100cqw/52,100cqh/66)]">
                <div aria-hidden="true" className="grid min-h-0 flex-1 items-center">
                    <div className="relative h-[40.4em]">
                        {/* Cut off at the slot: what is above it is still in the printer. */}
                        <div className="absolute inset-x-0 top-[9em] mx-auto h-[21.4em] w-[30em] [clip-path:inset(0_-20em_-20em)]">
                            {sheets.map((sheet) => (
                                <FallingSheet
                                    key={sheet.nth}
                                    sheet={sheet}
                                    label={labels[sheet.index]}
                                    held={!here && sheet.index === total - 1}
                                    onOff={() => kick(sheet.pace)}
                                    onDown={() => onDown(sheet)}
                                />
                            ))}
                        </div>
                        <div className="absolute inset-x-0 top-0 mx-auto h-[9.6em] w-[40em]">
                            <PrinterMachine ref={machine} working={!out} />
                        </div>
                    </div>
                </div>

                {/* The words stand above the number's foot: on a small screen a notice covers the middle of the lowest line. */}
                <div dir={dir} className={cn(FERMI_DISPLAY, "mx-[4em] mb-[3em] flex items-baseline justify-between font-bold")}>
                    <div>
                        <p className="mb-[2em] leading-none text-white/85"><span className="text-[2.1em]">{t("printing.printer.labels")}</span></p>
                        <p className="font-(family-name:--font-fermi-digits) font-extrabold leading-[0.95] tabular-nums"><RollingNumber value={landed} duration={0.5} className="text-[9.6em]" /></p>
                    </div>
                    <div role="status" className="text-end leading-none">
                        {out ? <p className="animate-window-in text-[#ffd29a]"><span className="text-[2.3em]">{t(packed ? "printing.printer.readyPacked" : "printing.printer.ready")}</span></p> : <p className="text-white/85"><span className="text-[1.8em]">{t("printing.printer.making")}</span></p>}
                        {progress && <p className="mt-[1.4em] text-white/85"><span className="text-[1.7em]">{progress.text}</span></p>}
                    </div>
                </div>
            </div>
            {progress && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 origin-left bg-white" style={{ transform: `scaleX(${progress.share})`, transition: `transform ${MOTION.slow}s` }} />}
        </div>
    );
}
