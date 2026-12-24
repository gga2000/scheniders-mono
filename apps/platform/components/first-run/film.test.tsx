// @vitest-environment jsdom
// A loaded player holds tens of MB, so one exists only while its clip is on screen.

import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FilmClip, PageFilm, useCoversPageFilm } from "./film";

const load = vi.fn();
const play = vi.fn<() => Promise<void>>();

beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    load.mockReset();
    play.mockReset().mockResolvedValue(undefined);
    // jsdom has no media playback.
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(load);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const player = () => document.querySelector("video");

describe("FilmClip", () => {
    it("loads the next clip ahead, and plays it in the same player when its turn comes", () => {
        const { rerender } = render(<FilmClip name="shop" active={false} />);
        const video = player();
        expect(video?.getAttribute("src")).toBe("/onboarding/shop.mp4");
        expect(play).not.toHaveBeenCalled();
        rerender(<FilmClip name="shop" active />);
        expect(player()).toBe(video);
        expect(play).toHaveBeenCalledTimes(1);
        expect(load).not.toHaveBeenCalled();
    });

    it("starts again in a new player when it is called back", () => {
        const { rerender } = render(<FilmClip name="shop" active />);
        const video = player();
        rerender(<FilmClip name="shop" active={false} />);
        rerender(<FilmClip name="shop" active />);
        expect(player()).not.toBe(video);
        expect(player()?.getAttribute("src")).toBe("/onboarding/shop.mp4");
    });

    it("keeps a clip that is done while the next fades in over it, then frees its player", () => {
        const { rerender } = render(<FilmClip name="shop" active />);
        const video = player();
        rerender(<FilmClip name="shop" active={false} />);
        expect(player()).toBe(video);
        act(() => vi.advanceTimersByTime(1200));
        expect(player()).toBeNull();
        expect(video?.hasAttribute("src")).toBe(false);
        expect(load).toHaveBeenCalledTimes(1);
    });

    it("frees the player when the page is left", () => {
        const { unmount } = render(<FilmClip name="shop" active />);
        const video = player();
        unmount();
        expect(video?.hasAttribute("src")).toBe(false);
        expect(load).toHaveBeenCalledTimes(1);
    });

    it("holds the last frame as a picture once the clip has ended", async () => {
        vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 0, height: 0 }));
        render(<FilmClip name="shop" active />);
        const video = player();
        if (!video) throw new Error("no player");
        fireEvent.ended(video);
        await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
        expect(player()).toBeNull();
        expect(load).toHaveBeenCalledTimes(1);
    });

    it("shows the still when playing is refused, but not when a play was only cut short", async () => {
        play.mockRejectedValueOnce(new DOMException("cut short", "AbortError"));
        const { unmount } = render(<FilmClip name="shop" active />);
        await act(async () => { await Promise.resolve(); });
        expect(player()).toBeTruthy();
        unmount();
        play.mockRejectedValueOnce(new DOMException("no gesture", "NotAllowedError"));
        render(<FilmClip name="shop" active />);
        await waitFor(() => expect(document.querySelector("img")?.getAttribute("src")).toBe("/onboarding/shop.jpg"));
        expect(player()).toBeNull();
    });
});

function Cover() {
    useCoversPageFilm();
    return null;
}

describe("PageFilm", () => {
    it("waits behind a full-screen part, then plays from the start", () => {
        const { rerender } = render(<><PageFilm name="page-orders" /><Cover /></>);
        expect(player()).toBeNull();
        expect(document.querySelector("img")?.getAttribute("src")).toBe("/onboarding/page-orders.jpg");
        rerender(<PageFilm name="page-orders" />);
        expect(player()?.getAttribute("src")).toBe("/onboarding/page-orders.mp4");
    });
});
