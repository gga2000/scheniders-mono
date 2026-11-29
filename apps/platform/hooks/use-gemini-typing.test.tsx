/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

const recorder = vi.hoisted(() => ({
    args: null as null | { maxSeconds: number; onDone: (clip: Blob) => void | Promise<void>; onFailure: (f: "blocked" | "failed") => void },
}));
vi.mock("@/hooks/use-voice-recorder", () => ({
    useVoiceRecorder: (args: NonNullable<typeof recorder.args>) => {
        recorder.args = args;
        return { supported: true, recording: false, seconds: 0, start: vi.fn(), stop: vi.fn() };
    },
}));

const authedFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/authed-fetch", () => ({ authedFetch }));

import { useGeminiTyping } from "./use-gemini-typing";

function setup(language: "ar" | "en" = "ar") {
    const onText = vi.fn();
    const onFailure = vi.fn();
    const hook = renderHook(() => useGeminiTyping({ language, onText, onFailure }));
    return { hook, onText, onFailure };
}

async function finishRecording() {
    await act(async () => {
        await recorder.args?.onDone(new Blob(["x"], { type: "audio/webm" }));
    });
}

afterEach(() => {
    authedFetch.mockReset();
    recorder.args = null;
});

describe("useGeminiTyping", () => {
    it("records up to 30 seconds", () => {
        setup();
        expect(recorder.args?.maxSeconds).toBe(30);
    });

    it("sends the recording with the app's language and hands back the words", async () => {
        authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, text: "Size large" })));
        const { onText } = setup("en");
        await finishRecording();
        const [url, init] = authedFetch.mock.calls[0];
        expect(url).toBe("/api/voice/transcribe");
        expect((init.body as FormData).get("lang")).toBe("en");
        expect((init.body as FormData).get("audio")).toBeInstanceOf(Blob);
        expect(onText).toHaveBeenCalledWith("Size large");
    });

    it("says nothing was heard when Gemini wrote nothing", async () => {
        authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, text: "" })));
        const { onText, onFailure } = setup();
        await finishRecording();
        expect(onText).not.toHaveBeenCalled();
        expect(onFailure).toHaveBeenCalledWith("no-speech");
    });

    it("says the day is used up on 429", async () => {
        authedFetch.mockResolvedValueOnce(new Response("{}", { status: 429 }));
        const { onFailure } = setup();
        await finishRecording();
        expect(onFailure).toHaveBeenCalledWith("limit");
    });

    it("says why when the Gemini budget refuses, even on a 429", async () => {
        authedFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ success: false, code: "gemini_store_day" }), { status: 429, headers: { "content-type": "application/json" } }),
        );
        const { onFailure } = setup();
        await finishRecording();
        expect(onFailure).toHaveBeenCalledWith("gemini_store_day");
    });

    it("says it failed when the server can't read it", async () => {
        authedFetch.mockResolvedValueOnce(new Response("{}", { status: 502 }));
        const { onFailure } = setup();
        await finishRecording();
        expect(onFailure).toHaveBeenCalledWith("failed");
    });

    it("is busy only while Gemini reads", async () => {
        let answer: (r: Response) => void = () => {};
        authedFetch.mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)));
        const { hook } = setup();
        expect(hook.result.current.reading).toBe(false);
        let done: Promise<void> | void = undefined;
        act(() => {
            done = recorder.args?.onDone(new Blob(["x"]));
        });
        expect(hook.result.current.reading).toBe(true);
        await act(async () => {
            answer(new Response(JSON.stringify({ text: "قرب جامع" })));
            await done;
        });
        expect(hook.result.current.reading).toBe(false);
    });

    it("tells a blocked mic from other recorder failures", () => {
        const { onFailure } = setup();
        act(() => recorder.args?.onFailure("blocked"));
        act(() => recorder.args?.onFailure("failed"));
        expect(onFailure.mock.calls).toEqual([["blocked"], ["failed"]]);
    });
});
