/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useVoiceRecorder } from "./use-voice-recorder";

class FakeRecorder {
    static isTypeSupported = () => true;
    static last: FakeRecorder | null = null;
    state: RecordingState = "inactive";
    mimeType = "audio/webm";
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    constructor() {
        FakeRecorder.last = this;
    }
    start() {
        this.state = "recording";
    }
    stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["sound"], { type: "audio/webm" }) });
        this.onstop?.();
    }
}

const track = { stop: vi.fn() };

beforeEach(() => {
    vi.stubGlobal("MediaRecorder", FakeRecorder);
    Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [track] })) },
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    track.stop.mockClear();
});

function setup() {
    const onDone = vi.fn();
    const onFailure = vi.fn();
    const hook = renderHook(() => useVoiceRecorder({ maxSeconds: 60, onDone, onFailure }));
    return { hook, onDone };
}

describe("useVoiceRecorder", () => {
    it("hands the clip on when the merchant stops", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const { hook, onDone } = setup();
        await act(() => hook.result.current.start());
        expect(hook.result.current.recording).toBe(true);
        vi.setSystemTime(Date.now() + 3000);
        act(() => hook.result.current.stop());
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(hook.result.current.recording).toBe(false);
    });

    it("throws the clip away and lets go of the mic on cancel", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const { hook, onDone } = setup();
        await act(() => hook.result.current.start());
        vi.setSystemTime(Date.now() + 3000);
        act(() => hook.result.current.cancel());
        expect(hook.result.current.recording).toBe(false);
        expect(FakeRecorder.last?.state).toBe("inactive");
        expect(track.stop).toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });
});
