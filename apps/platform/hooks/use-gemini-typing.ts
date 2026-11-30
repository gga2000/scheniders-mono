"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { authedFetch } from "@/lib/authed-fetch";
import { useVoiceRecorder, type RecorderFailure } from "@/hooks/use-voice-recorder";
import { readGeminiRefusal, type GeminiRefusalCode } from "@/lib/gemini-refusal";
import { VOICE_TYPING_MAX_SECONDS } from "@/lib/voice/voice-typing-limits";
import type { SpeechFailure } from "@/lib/voice/speech-text";

/** `limit`: the store's or the member's day is used up; a refusal code: the platform's Gemini budget said no. */
export type GeminiTypingFailure = SpeechFailure | "limit" | GeminiRefusalCode;

const TranscribeReply = z.object({ text: z.string() });

/**
 * The text-box mic where the browser has no free speech service (Brave,
 * Firefox, Opera): record what the merchant says, then Gemini writes it down
 * and `onText` gets the words. Hidden where the browser cannot record either.
 */
export function useGeminiTyping({ language, onText, onFailure }: {
    language: "ar" | "en";
    onText: (text: string) => void;
    onFailure: (failure: GeminiTypingFailure) => void;
}) {
    const [reading, setReading] = useState(false);
    const handlers = useRef({ onText, onFailure });

    useEffect(() => {
        handlers.current = { onText, onFailure };
    }, [onText, onFailure]);

    const onDone = useCallback(
        async (clip: Blob) => {
            setReading(true);
            try {
                const body = new FormData();
                body.append("audio", clip, "voice");
                body.append("lang", language);
                const response = await authedFetch("/api/voice/transcribe", { method: "POST", body });
                const refused = await readGeminiRefusal(response);
                if (refused) {
                    handlers.current.onFailure(refused);
                    return;
                }
                if (response.status === 429) {
                    handlers.current.onFailure("limit");
                    return;
                }
                if (!response.ok) {
                    handlers.current.onFailure("failed");
                    return;
                }
                const { text } = TranscribeReply.parse(await response.json());
                if (text.length === 0) {
                    handlers.current.onFailure("no-speech");
                    return;
                }
                handlers.current.onText(text);
            } catch (error) {
                console.error("[voice-typing] could not read the recording:", error);
                handlers.current.onFailure(navigator.onLine ? "failed" : "offline");
            } finally {
                setReading(false);
            }
        },
        [language],
    );

    const onRecorderFailure = useCallback(
        (failure: RecorderFailure) => handlers.current.onFailure(failure === "blocked" ? "blocked" : "failed"),
        [],
    );

    const recorder = useVoiceRecorder({ maxSeconds: VOICE_TYPING_MAX_SECONDS, onDone, onFailure: onRecorderFailure });

    return {
        supported: recorder.supported,
        recording: recorder.recording,
        reading,
        start: recorder.start,
        stop: recorder.stop,
    };
}
