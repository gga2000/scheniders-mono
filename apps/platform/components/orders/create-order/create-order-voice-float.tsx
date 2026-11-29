"use client";

import { useEffect, useState, type RefObject } from "react";
import { Check, Loader2, Square, X } from "lucide-react";
import { formatVoiceLength } from "@/lib/support/voice";
import type { CreateOrderModel } from "./use-create-order-model";

/** How long "filled" stays up after a voice fill, so the light can leave from it. */
export const VOICE_FLOAT_HOLD_MS = 1600;

/**
 * «احجي الطلب» while the merchant scrolls down to look over the fields: once
 * the strip is mostly out of sight, this floats at the bottom of New Order
 * with the clock, stop and cancel, then "writing" and "filled". Goes in the
 * box around the form's scroll area (`relative`), after it.
 */
export function CreateOrderVoiceFloat({ m, scroller }: { m: CreateOrderModel; scroller: RefObject<HTMLDivElement | null> }) {
    const { t, isAnalyzingVoice, autoFill, voiceRecorder: recorder } = m;
    const [stripInView, setStripInView] = useState(true);
    // The fill that last held "filled" up; a newer voice fill holds it again.
    const [heldRun, setHeldRun] = useState(autoFill.run);
    const holding = autoFill.source === "voice" && autoFill.run > 0 && autoFill.run !== heldRun;
    const active = recorder.recording || isAnalyzingVoice || holding;

    useEffect(() => {
        if (!holding) return;
        const id = window.setTimeout(() => setHeldRun(autoFill.run), VOICE_FLOAT_HOLD_MS);
        return () => window.clearTimeout(id);
    }, [holding, autoFill.run]);

    useEffect(() => {
        const root = scroller.current;
        const strip = root?.querySelector("[data-voice-strip]");
        if (!active || !root || !strip || typeof IntersectionObserver === "undefined") return;
        const observer = new IntersectionObserver(
            ([entry]) => setStripInView(entry.intersectionRatio >= 0.5),
            { root, threshold: [0, 0.5, 1] },
        );
        observer.observe(strip);
        return () => observer.disconnect();
    }, [active, scroller]);

    const shown = active && !stripInView;

    return (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
            <div
                data-shown={shown}
                inert={!shown}
                role="status"
                className="voice-float flex h-10 items-center gap-2 rounded-full border ps-3 pe-1.5 text-xs"
            >
                {recorder.recording ? (
                    <>
                        <span className="relative flex h-2.5 w-2.5 shrink-0">
                            <span className="absolute inset-0 rounded-full bg-red-500 opacity-60 motion-safe:animate-ping" />
                            <span className="relative h-2.5 w-2.5 rounded-full bg-red-600" />
                        </span>
                        <span className="font-medium text-foreground">{t("voice.order.listeningShort")}</span>
                        <span className="min-w-[2.25rem] text-[11px] tabular-nums text-muted">{formatVoiceLength(recorder.seconds)}</span>
                        <button
                            type="button"
                            onClick={recorder.stop}
                            className="flex h-7 items-center gap-1.5 rounded-full bg-red-600 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-red-700"
                        >
                            <Square className="h-2.5 w-2.5 fill-current" />
                            {t("voice.stop")}
                        </button>
                        <button
                            type="button"
                            onClick={recorder.cancel}
                            title={t("voice.order.cancel")}
                            aria-label={t("voice.order.cancel")}
                            className="flex h-7 w-7 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </>
                ) : isAnalyzingVoice ? (
                    <>
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-purple-600" />
                        <span className="pe-2 font-medium text-foreground">{t("voice.order.reading")}</span>
                    </>
                ) : (
                    <>
                        <div data-fill-origin="voice" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-100">
                            <Check className="h-3.5 w-3.5 text-purple-600" />
                        </div>
                        <span className="pe-2 font-medium text-foreground">{t("voice.order.filledShort")}</span>
                    </>
                )}
            </div>
        </div>
    );
}
