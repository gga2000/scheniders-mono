import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignupStep } from "@/lib/signup-draft";
import { HOLD_MS, REELS, sceneAfter, type SceneId } from "./reel";
import { labelSize } from "./scene-bottle";
import { SignupCinema } from "./signup-cinema";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));

/** Pictures that are here at once, unless a test holds them back. */
let decode: () => Promise<void>;
let lessMotion = false;

beforeEach(() => {
    vi.useFakeTimers();
    decode = () => Promise.resolve();
    lessMotion = false;
    HTMLImageElement.prototype.decode = () => decode();
    vi.stubGlobal("matchMedia", () => ({ matches: lessMotion, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "load").mockReturnValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const LIFT = 950;
const cinema = (step: SignupStep, name = "") => <SignupCinema step={step} trade="clothing" name={name} address={name && "noon.usefermi.com"} />;
const scene = () => screen.getByTestId("signup-cinema").dataset.scene;
/** React draws what a moment changed before the next one is waited for. */
const pass = async (ms: number) => {
    for (const part of [0, ms, 0]) await act(() => vi.advanceTimersByTimeAsync(part));
};

describe("SignupCinema", () => {
    it("plays the question's scenes in order, each for its own time, and stays on the last", async () => {
        render(cinema("sells"));
        const seen = [scene()];
        for (const id of REELS.sells.slice(0, -1)) {
            await pass((HOLD_MS[id] ?? 0) - 50);
            expect(scene()).toBe(id);
            await pass(50);
            seen.push(scene());
            await pass(LIFT);
        }
        expect(seen).toEqual(REELS.sells);
        await pass(60_000);
        expect(scene()).toBe("opened");
    });

    it("starts, and changes, only once the pictures are here", async () => {
        const waiting: (() => void)[] = [];
        decode = () => new Promise((resolve) => waiting.push(resolve));
        const arrive = () => act(async () => waiting.splice(0).forEach((resolve) => resolve()));
        render(cinema("sells"));
        const first = document.querySelector(".sc-on");
        await pass(30_000);
        expect(first?.hasAttribute("data-waits")).toBe(true);
        await arrive();
        expect(first?.hasAttribute("data-waits")).toBe(false);
        await pass(30_000);
        expect(scene()).toBe("books");
        await arrive();
        expect(scene()).toBe("roses");
    });

    it("a new question brings its own scene at once, from wherever the last one was", async () => {
        const { rerender } = render(cinema("sells"));
        await pass(HOLD_MS.books ?? 0);
        expect(scene()).toBe("roses");
        await pass(LIFT + 200);
        rerender(cinema("shop"));
        await pass(0);
        expect(scene()).toBe("bottle");
        // Back again: from the first shop.
        await pass(LIFT);
        rerender(cinema("sells"));
        await pass(0);
        expect(scene()).toBe("books");
    });

    it("with less motion stands still until the question changes", async () => {
        lessMotion = true;
        const { rerender } = render(cinema("sells"));
        await pass(60_000);
        expect(scene()).toBe("books");
        rerender(cinema("shop"));
        await pass(0);
        expect(scene()).toBe("bottle");
    });

    it("writes the name on the bottle and, once it is written, sprays and shows the address", async () => {
        const { rerender } = render(cinema("shop"));
        await pass(1000);
        const camera = () => document.querySelector<HTMLElement>(".sc-camera")?.dataset.close;
        expect(camera()).toBe("true");
        expect(screen.getByTestId("signup-bottle-name").textContent).toBe("signup.look.name");
        rerender(cinema("shop", "No"));
        await pass(400);
        rerender(cinema("shop", "Noon"));
        await pass(1000);
        // Still in close: the last letter is a second old.
        expect(camera()).toBe("true");
        expect(screen.queryByText("noon.usefermi.com")).toBeNull();
        await pass(400);
        expect(camera()).toBeUndefined();
        expect(screen.getByText("noon.usefermi.com")).toBeTruthy();
        const perfume = () => document.querySelector<HTMLElement>(".sc-perfume")?.dataset.on;
        expect(perfume()).toBeUndefined();
        await pass(1300);
        expect(perfume()).toBe("true");
    });
});

describe("sceneAfter", () => {
    it("has the next question's first scene ready behind the last one", () => {
        expect(sceneAfter("opened", "sells")).toBe("bottle");
        expect(sceneAfter("bottle", "shop")).toBe("shop");
        expect(sceneAfter("gold", "account")).toBeNull();
    });

    it("every scene that is not the last of its question has its time", () => {
        const passing = Object.values(REELS).flatMap((reel) => reel.slice(0, -1)) as SceneId[];
        expect(passing.filter((id) => !HOLD_MS[id])).toEqual([]);
    });
});

describe("labelSize", () => {
    it("keeps a short name large on one line, and a long one on two", () => {
        expect(labelSize("نور")).toBe(1.35);
        expect(labelSize("حلويات أم زينب")).toBeGreaterThan(0.7);
        expect(labelSize("حلويات أم زينب")).toBeLessThanOrEqual(0.88);
    });
});
