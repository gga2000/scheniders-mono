"use client";

import { useCallback, useEffect, useRef } from "react";
import { Loader2, Mic, Square } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { toast } from "@/hooks/use-toast";
import { useGeminiTyping, type GeminiTypingFailure } from "@/hooks/use-gemini-typing";
import { GEMINI_REFUSAL_MESSAGE_KEY } from "@/lib/gemini-refusal";
import { useSpeechToText } from "@/hooks/use-speech-to-text";
import { appendSpoken, heardText, SPEECH_LANG, type HeardPiece } from "@/lib/voice/speech-text";
import { cn } from "@/lib/utils";

const FAILURE_KEY: Record<GeminiTypingFailure, string> = {
    blocked: "voice.blocked",
    "no-mic": "voice.noMic",
    "no-speech": "voice.noSpeech",
    offline: "voice.offline",
    failed: "voice.failed",
    limit: "voice.limit",
    ...GEMINI_REFUSAL_MESSAGE_KEY,
};

/**
 * The small mic at the edge of a text box. Press, talk, and the words are
 * written into the box after whatever is already typed.
 *
 * Where the browser has a free speech service (Chrome, Edge, Safari) the
 * words appear while you talk. Where it has none (Brave, Firefox, Opera) the
 * mic records, and Gemini writes the words in when you press stop. Hidden
 * only where the browser can do neither.
 *
 * Place it inside a `relative` wrapper next to the box, and give the box
 * end padding (`pr-10`) so text never runs under it.
 */
export function VoiceMicButton({ value, onValueChange, onListening, maxLength, disabled = false, className }: {
    value: string;
    onValueChange: (value: string) => void;
    /** Told when the mic opens and when it closes, for a screen that shows it is listening. */
    onListening?: (listening: boolean) => void;
    maxLength?: number;
    disabled?: boolean;
    className?: string;
}) {
    const { t, language } = useLanguage();
    // What was in the box when the merchant pressed the mic.
    const typedRef = useRef(value);

    const onText = useCallback(
        (text: string) => {
            // The last words often come after the box was sent: they are in what went out.
            if (!disabled) onValueChange(appendSpoken(typedRef.current, text, maxLength));
        },
        [disabled, onValueChange, maxLength],
    );
    const onHeard = useCallback((pieces: HeardPiece[]) => onText(heardText(pieces)), [onText]);
    const onFailure = useCallback((failure: GeminiTypingFailure) => toast.error(t(FAILURE_KEY[failure])), [t]);

    const browser = useSpeechToText({ lang: SPEECH_LANG[language], onHeard, onFailure });
    const gemini = useGeminiTyping({ language, onText, onFailure });

    const mic = browser.supported
        ? { listening: browser.listening, reading: false, start: browser.start, stop: browser.stop }
        : gemini.supported
            ? { listening: gemini.recording, reading: gemini.reading, start: () => void gemini.start(), stop: gemini.stop }
            : null;
    const open = mic?.listening ?? false;
    const close = mic?.stop;
    useEffect(() => {
        if (!open) return;
        onListening?.(true);
        return () => onListening?.(false);
    }, [open, onListening]);
    useEffect(() => {
        if (open && disabled) close?.();
    }, [open, disabled, close]);

    if (!mic) return null;
    const { listening, reading, start, stop } = mic;

    const label = reading ? t("voice.reading") : listening ? t("voice.stop") : t("voice.start");
    return (
        <button
            type="button"
            onClick={() => {
                if (listening) {
                    stop();
                    return;
                }
                typedRef.current = value;
                start();
            }}
            disabled={disabled || reading}
            aria-label={label}
            aria-pressed={listening}
            aria-busy={reading}
            title={label}
            className={cn(
                "absolute z-[1] flex h-7 w-7 items-center justify-center rounded-lg transition-colors max-md:h-11 max-md:w-11 max-md:[&_svg]:h-5 max-md:[&_svg]:w-5",
                "disabled:cursor-not-allowed disabled:opacity-40",
                listening
                    // The ! holds it red where the dark orders page repaints every small or pressed button (orders-dark.css).
                    ? "bg-red-600! text-white! shadow-[0_0_0_4px_rgba(220,38,38,0.15)]! motion-safe:animate-pulse"
                    : "text-muted hover:bg-foreground/5 hover:text-foreground",
                className,
            )}
        >
            {reading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
            ) : listening ? (
                <Square className="h-3 w-3 fill-current" />
            ) : (
                <Mic className="h-4 w-4" />
            )}
        </button>
    );
}
