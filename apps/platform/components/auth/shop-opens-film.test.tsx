/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MotionGlobalConfig } from "framer-motion";
import { OPENING_FILM, OPENING_MS, OPENING_START_MS } from "@/components/first-run/shutter-opening";
import { ShopOpensFilm } from "./shop-opens-film";

/** Answers every media query the film asks; `lessMotion` is the reader's reduced-motion setting. */
function stubMedia(lessMotion: boolean): void {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: lessMotion && query.includes("prefers-reduced-motion"), media: query, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList);
}

beforeAll(() => {
    MotionGlobalConfig.skipAnimations = true;
    // jsdom has no media playback.
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);
});
beforeEach(() => {
    stubMedia(false);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const film = () => screen.queryByTestId("signup-shop-opens");
const video = () => document.querySelector("video") as HTMLVideoElement;
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

function show(shopName = "Noon") {
    const onDone = vi.fn();
    render(<ShopOpensFilm shopName={shopName} onDone={onDone} />);
    return onDone;
}

describe("ShopOpensFilm: the new shop's shutter rolls up after sign-up", () => {
    it("plays the whole clip over the screen, then hands on once and holds its last frame", () => {
        const onDone = show();
        expect(video().getAttribute("src")).toBe(`/onboarding/${OPENING_FILM}.mp4`);
        fireEvent.playing(video());
        wait(OPENING_MS - 1);
        expect(onDone).not.toHaveBeenCalled();
        wait(1);
        expect(onDone).toHaveBeenCalledTimes(1);
        // The next page takes its place; until then the street stays on screen.
        expect(film()).not.toBeNull();
        wait(OPENING_MS);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("raises the shop's name and «محلك جاهز» over the street once the clip moves", () => {
        show("Noon Perfumes");
        // The rising words keep their gaps with no-break spaces.
        const text = () => (film()?.textContent ?? "").replace(/\u00a0/g, " ");
        expect(text()).not.toContain("Noon Perfumes");
        fireEvent.playing(video());
        expect(text()).toContain("Noon Perfumes");
        expect(text()).toContain(film()?.getAttribute("aria-label") ?? "-");
    });

    it("hands on at once when skipped", () => {
        const onDone = show();
        fireEvent.playing(video());
        fireEvent.click(screen.getByTestId("signup-shop-opens-skip"));
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("signup-shop-opens-skip")).toBeNull();
    });

    it("does not keep the owner waiting on a clip that cannot start", () => {
        const onDone = show();
        wait(OPENING_START_MS - 1);
        expect(onDone).not.toHaveBeenCalled();
        wait(1);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("has no film when less motion is asked", () => {
        stubMedia(true);
        const onDone = show();
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(document.querySelector("video")).toBeNull();
    });
});
