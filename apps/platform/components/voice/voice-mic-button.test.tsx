/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { VoiceMicButton } from "./voice-mic-button";

const toastError = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ toast: { error: (...a: unknown[]) => toastError(...a) } }));

/** The Gemini mic, off unless a test turns it on; its callbacks are kept for the test to call. */
const gemini = vi.hoisted(() => ({
    supported: false,
    recording: false,
    reading: false,
    start: vi.fn(async () => {}),
    stop: vi.fn(),
    onText: null as ((text: string) => void) | null,
    onFailure: null as ((failure: string) => void) | null,
}));
vi.mock("@/hooks/use-gemini-typing", () => ({
    useGeminiTyping: (args: { onText: (text: string) => void; onFailure: (failure: string) => void }) => {
        gemini.onText = args.onText;
        gemini.onFailure = args.onFailure;
        return { supported: gemini.supported, recording: gemini.recording, reading: gemini.reading, start: gemini.start, stop: gemini.stop };
    },
}));

/** Stands in for the browser's speech service; the test plays its events. */
class FakeSpeech {
    static last: FakeSpeech | null = null;
    lang = "";
    continuous = true;
    interimResults = false;
    maxAlternatives = 0;
    onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null = null;
    onerror: ((event: { error: string }) => void) | null = null;
    onend: (() => void) | null = null;
    start = vi.fn();
    stop = vi.fn(() => this.onend?.());
    abort = vi.fn();
    constructor() {
        FakeSpeech.last = this;
    }
    hear(...pieces: [string, boolean][]) {
        const results = pieces.map(([transcript, isFinal]) => ({ 0: { transcript, confidence: 1 }, isFinal, length: 1 }));
        this.onresult?.({ results: results as unknown as SpeechRecognitionResultList });
    }
}

type SpeechWindow = Window & { webkitSpeechRecognition?: typeof FakeSpeech };

function Box({ initial = "", maxLength, onChange }: { initial?: string; maxLength?: number; onChange: (v: string) => void }) {
    return <VoiceMicButton value={initial} onValueChange={onChange} maxLength={maxLength} />;
}

type BraveNavigator = Navigator & { brave?: object };

beforeEach(() => {
    FakeSpeech.last = null;
    (window as SpeechWindow).webkitSpeechRecognition = FakeSpeech;
    Object.assign(gemini, { supported: false, recording: false, reading: false, onText: null, onFailure: null });
    gemini.start.mockClear();
    gemini.stop.mockClear();
});

afterEach(() => {
    cleanup();
    delete (window as SpeechWindow).webkitSpeechRecognition;
    delete (navigator as BraveNavigator).brave;
    toastError.mockReset();
});

describe("VoiceMicButton", () => {
    it("hides where the browser can neither listen nor record", () => {
        delete (window as SpeechWindow).webkitSpeechRecognition;
        render(<Box onChange={vi.fn()} />);
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("listens in Iraqi Arabic, one phrase per press, with live guesses", () => {
        render(<Box onChange={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: "voice.start" }));
        const speech = FakeSpeech.last;
        expect(speech?.start).toHaveBeenCalledTimes(1);
        expect(speech?.lang).toBe("ar-IQ");
        expect(speech?.continuous).toBe(false);
        expect(speech?.interimResults).toBe(true);
        expect(screen.getByRole("button", { name: "voice.stop" }).getAttribute("aria-pressed")).toBe("true");
    });

    it("writes words into the box while talking, after what was typed", () => {
        const onChange = vi.fn();
        render(<Box initial="الكرادة" onChange={onChange} />);
        fireEvent.click(screen.getByRole("button"));
        act(() => FakeSpeech.last?.hear(["قرب", false]));
        expect(onChange).toHaveBeenLastCalledWith("الكرادة قرب");
        act(() => FakeSpeech.last?.hear(["قرب جامع الأورفلي", true]));
        expect(onChange).toHaveBeenLastCalledWith("الكرادة قرب جامع الأورفلي");
    });

    it("keeps to the box's limit", () => {
        const onChange = vi.fn();
        render(<Box initial="abc" maxLength={6} onChange={onChange} />);
        fireEvent.click(screen.getByRole("button"));
        act(() => FakeSpeech.last?.hear(["defgh", true]));
        expect(onChange).toHaveBeenLastCalledWith("abc de");
    });

    it("stops on the second press and goes back to the mic", () => {
        render(<Box onChange={vi.fn()} />);
        fireEvent.click(screen.getByRole("button"));
        const speech = FakeSpeech.last;
        fireEvent.click(screen.getByRole("button", { name: "voice.stop" }));
        expect(speech?.stop).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("button", { name: "voice.start" })).toBeTruthy();
    });

    it("goes back to the mic when the service ends on a pause", () => {
        render(<Box onChange={vi.fn()} />);
        fireEvent.click(screen.getByRole("button"));
        act(() => FakeSpeech.last?.onend?.());
        expect(screen.getByRole("button", { name: "voice.start" })).toBeTruthy();
    });

    it("says what went wrong when the mic is blocked", () => {
        render(<Box onChange={vi.fn()} />);
        fireEvent.click(screen.getByRole("button"));
        act(() => FakeSpeech.last?.onerror?.({ error: "not-allowed" }));
        expect(toastError).toHaveBeenCalledWith("voice.blocked");
    });

    it("stays quiet when the mic was stopped on purpose", () => {
        render(<Box onChange={vi.fn()} />);
        fireEvent.click(screen.getByRole("button"));
        act(() => FakeSpeech.last?.onerror?.({ error: "aborted" }));
        expect(toastError).not.toHaveBeenCalled();
    });

    it("tells the screen around it when it opens and closes", () => {
        const onListening = vi.fn();
        render(<VoiceMicButton value="" onValueChange={vi.fn()} onListening={onListening} />);
        expect(onListening).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button"));
        expect(onListening.mock.calls).toEqual([[true]]);
        act(() => FakeSpeech.last?.onend?.());
        expect(onListening.mock.calls).toEqual([[true], [false]]);
    });

    it("closes when the box is sent, and late words don't fill it again", () => {
        const onChange = vi.fn();
        const box = (disabled: boolean) => <VoiceMicButton value="" onValueChange={onChange} disabled={disabled} />;
        const { rerender } = render(box(false));
        fireEvent.click(screen.getByRole("button"));
        const speech = FakeSpeech.last;
        rerender(box(true));
        expect(speech?.stop).toHaveBeenCalledTimes(1);
        act(() => speech?.hear(["شلون الشغل", true]));
        expect(onChange).not.toHaveBeenCalled();
    });

    it("lets go of the mic when the box goes away", () => {
        const { unmount } = render(<Box onChange={vi.fn()} />);
        fireEvent.click(screen.getByRole("button"));
        const speech = FakeSpeech.last;
        unmount();
        expect(speech?.abort).toHaveBeenCalledTimes(1);
    });
});

describe("VoiceMicButton where the browser has no free speech service", () => {
    it("uses the Gemini mic in Brave, whose speech service always fails", () => {
        (navigator as BraveNavigator).brave = {};
        gemini.supported = true;
        render(<Box onChange={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: "voice.start" }));
        expect(gemini.start).toHaveBeenCalledTimes(1);
        expect(FakeSpeech.last).toBeNull();
    });

    it("uses the Gemini mic where there is no speech service (Firefox)", () => {
        delete (window as SpeechWindow).webkitSpeechRecognition;
        gemini.supported = true;
        render(<Box onChange={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: "voice.start" }));
        expect(gemini.start).toHaveBeenCalledTimes(1);
    });

    it("stops recording on the second press", () => {
        delete (window as SpeechWindow).webkitSpeechRecognition;
        gemini.supported = true;
        gemini.recording = true;
        render(<Box onChange={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: "voice.stop" }));
        expect(gemini.stop).toHaveBeenCalledTimes(1);
    });

    it("shows it is typing and can't be pressed while Gemini reads", () => {
        delete (window as SpeechWindow).webkitSpeechRecognition;
        gemini.supported = true;
        gemini.reading = true;
        render(<Box onChange={vi.fn()} />);
        const button = screen.getByRole("button", { name: "voice.reading" });
        expect(button.hasAttribute("disabled")).toBe(true);
        expect(button.getAttribute("aria-busy")).toBe("true");
    });

    it("writes Gemini's words after what was typed, within the box's limit", () => {
        delete (window as SpeechWindow).webkitSpeechRecognition;
        gemini.supported = true;
        const onChange = vi.fn();
        render(<Box initial="قطعتين" maxLength={15} onChange={onChange} />);
        fireEvent.click(screen.getByRole("button"));
        act(() => gemini.onText?.("لون أسود حجم كبير"));
        expect(onChange).toHaveBeenLastCalledWith("قطعتين لون أسود");
    });

    it("says when the store's day of voice typing is used up", () => {
        delete (window as SpeechWindow).webkitSpeechRecognition;
        gemini.supported = true;
        render(<Box onChange={vi.fn()} />);
        act(() => gemini.onFailure?.("limit"));
        expect(toastError).toHaveBeenCalledWith("voice.limit");
    });

    it("says when the platform's day of AI reading is used up", () => {
        delete (window as SpeechWindow).webkitSpeechRecognition;
        gemini.supported = true;
        render(<Box onChange={vi.fn()} />);
        act(() => gemini.onFailure?.("gemini_platform_day"));
        expect(toastError).toHaveBeenCalledWith("aiReader.platformDay");
    });
});
