// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bell = vi.hoisted(() => ({ rings: 0 }));
vi.mock("@/hooks/use-notification-chime", () => ({ bellRingsFor: () => bell.rings }));

/** What came out of the speaker, by how long it is. */
let played: number[] = [];
const speaker = { resume: vi.fn(async () => {}), suspend: vi.fn(async () => {}), destination: {} };

class Param {
    value = 0;
    setValueAtTime = () => this;
    linearRampToValueAtTime = () => this;
    exponentialRampToValueAtTime = () => this;
    setTargetAtTime = () => this;
}
class SoundNode {
    frequency = new Param();
    gain = new Param();
    onended: (() => void) | null = null;
    private readonly buffer: { length: number } | undefined;
    constructor(readonly context: unknown, options?: { buffer?: { length: number } }) {
        this.buffer = options?.buffer;
    }
    connect = <T,>(to: T) => to;
    stop = () => {};
    start = () => {
        if (this.context !== speaker || !this.buffer) return;
        played.push(this.buffer.length);
        this.onended?.();
    };
}
const bufferOf = (length: number) => {
    const ears = [new Float32Array(length).fill(0.5), new Float32Array(length).fill(0.5)];
    return { length, getChannelData: (ear: number) => ears[ear] };
};

beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    played = [];
    bell.rings = 0;
    vi.stubGlobal("AudioContext", vi.fn(function () { return speaker; }));
    vi.stubGlobal("OfflineAudioContext", class {
        destination = {};
        constructor(_ears: number, readonly length: number) {}
        createBuffer = (_ears: number, length: number) => bufferOf(length);
        startRendering = async () => bufferOf(this.length);
    });
    for (const node of ["OscillatorNode", "GainNode", "ConvolverNode", "AudioBufferSourceNode"]) vi.stubGlobal(node, SoundNode);
    Object.defineProperty(navigator, "userActivation", { configurable: true, value: { hasBeenActive: true } });
    speaker.suspend.mockClear();
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("his voice", () => {
    it("sings, and closes the speaker after itself", async () => {
        const { sing } = await import("./bimo-voice");
        await sing("new");
        expect(played).toHaveLength(1);
        expect(speaker.suspend).toHaveBeenCalledOnce();
    });
    it("stays silent until the merchant has pressed something", async () => {
        Object.defineProperty(navigator, "userActivation", { configurable: true, value: { hasBeenActive: false } });
        const { sing } = await import("./bimo-voice");
        await sing("new");
        expect(played).toEqual([]);
        expect(AudioContext).not.toHaveBeenCalled();
    });
    it("lets the bell ring out first, and then sings only the last of what waited", async () => {
        const { sing } = await import("./bimo-voice");
        bell.rings = 900;
        const all = Promise.all([sing("coin"), sing("coin", 2), sing("paid")]);
        await vi.advanceTimersByTimeAsync(800);
        expect(played).toEqual([]);
        bell.rings = 0;
        await vi.advanceTimersByTimeAsync(200);
        await all;
        await sing("paid");
        expect(played).toHaveLength(2);
        expect(played[0]).toBe(played[1]);
    });
    it("says nothing in a tab nobody sees", async () => {
        const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
        const { sing } = await import("./bimo-voice");
        await sing("new");
        expect(played).toEqual([]);
        hidden.mockRestore();
    });
});
