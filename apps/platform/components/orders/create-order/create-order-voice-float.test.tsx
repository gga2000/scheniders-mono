/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { CreateOrderVoiceFloat, VOICE_FLOAT_HOLD_MS } from "./create-order-voice-float";
import { NO_FILL, type AutoFill } from "./fill-effect";
import type { CreateOrderModel } from "./use-create-order-model";

let report: ((ratio: number) => void) | null = null;

beforeEach(() => {
    report = null;
    vi.stubGlobal("IntersectionObserver", class {
        constructor(private readonly callback: IntersectionObserverCallback) {}
        observe() {
            report = (ratio) => act(() => this.callback([{ intersectionRatio: ratio } as IntersectionObserverEntry], this as unknown as IntersectionObserver));
        }
        disconnect() {
            report = null;
        }
    });
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const recorder = { supported: true, recording: false, seconds: 12, start: vi.fn(), stop: vi.fn(), cancel: vi.fn() };

function Form({ recording = false, reading = false, fill = NO_FILL }: { recording?: boolean; reading?: boolean; fill?: AutoFill }) {
    const scroller = useRef<HTMLDivElement>(null);
    const m = { t: (key: string) => key, isAnalyzingVoice: reading, autoFill: fill, voiceRecorder: { ...recorder, recording } } as unknown as CreateOrderModel;
    return (
        <div>
            <div ref={scroller}>
                <div data-voice-strip />
            </div>
            <CreateOrderVoiceFloat m={m} scroller={scroller} />
        </div>
    );
}

const pill = () => screen.getByRole("status", { hidden: true });

describe("CreateOrderVoiceFloat", () => {
    it("floats in while recording once the strip scrolls out of sight, and out when it is back", () => {
        render(<Form recording />);
        expect(pill().dataset.shown).toBe("false");
        report?.(0.2);
        expect(pill().dataset.shown).toBe("true");
        expect(pill().textContent).toContain("0:12");
        report?.(0.8);
        expect(pill().dataset.shown).toBe("false");
    });

    it("stops or throws the recording away", () => {
        render(<Form recording />);
        report?.(0);
        fireEvent.click(screen.getByText("voice.stop"));
        expect(recorder.stop).toHaveBeenCalled();
        fireEvent.click(screen.getByLabelText("voice.order.cancel"));
        expect(recorder.cancel).toHaveBeenCalled();
    });

    it("stays away when nothing is being recorded", () => {
        render(<Form />);
        expect(report).toBeNull();
        expect(pill().dataset.shown).toBe("false");
        expect(pill().hasAttribute("inert")).toBe(true);
    });

    it("shows 'filled' for a moment after a voice fill, for the light to leave from", () => {
        vi.useFakeTimers();
        const { rerender } = render(<Form reading />);
        report?.(0);
        rerender(<Form fill={{ run: 1, source: "voice", fields: ["phone"] }} />);
        expect(pill().dataset.shown).toBe("true");
        expect(pill().querySelector('[data-fill-origin="voice"]')).not.toBeNull();
        act(() => vi.advanceTimersByTime(VOICE_FLOAT_HOLD_MS));
        expect(pill().dataset.shown).toBe("false");
    });
});
