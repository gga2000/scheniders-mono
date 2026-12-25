/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MotionGlobalConfig } from "framer-motion";
import { OPENING_FILM, OPENING_MS, OPENING_START_MS } from "@/components/first-run/shutter-opening";
import { GuideDone } from "./guide-done";

const phone = vi.hoisted(() => ({ is: false }));
const shop = vi.hoisted(() => ({ resolved: true }));
const toDataURL = vi.hoisted(() => vi.fn(async (url: string) => `data:image/png;base64,${btoa(url)}`));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => phone.is }));
vi.mock("@/hooks/use-storefront-url", () => ({ useStorefrontUrlState: (slug: string) => ({ url: `https://${slug}.usefermi.com`, resolved: shop.resolved }) }));
vi.mock("@/components/shared/live-shop-phone", () => ({ LiveShopPhone: ({ url }: { url: string | null }) => <div data-testid="shop">{url}</div> }));
vi.mock("qrcode", () => ({ toDataURL }));

/** Answers every media query the card and its film ask; `lessMotion` is the reader's reduced-motion setting. */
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
    phone.is = false;
    shop.resolved = true;
    toDataURL.mockClear();
    stubMedia(true);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

function show() {
    const calls = { onClose: vi.fn(), onFirstOrder: vi.fn() };
    render(<GuideDone locale="en" slug="noon" tenantId="t" shopName="Noon" soundOn={false} onToggleSound={() => undefined} {...calls} />);
    return calls;
}

describe("GuideDone: the shop is open", () => {
    it("shows the real shop, a code that opens it, and its link", async () => {
        show();
        expect(screen.getByTestId("shop").textContent).toBe("https://noon.usefermi.com");
        const code = await screen.findByTestId("merchant-guide-done-code");
        expect(code.getAttribute("src")).toBe(`data:image/png;base64,${btoa("https://noon.usefermi.com")}`);
        expect((document.querySelector("input[readonly]") as HTMLInputElement).value).toBe("noon.usefermi.com");
        expect(screen.getByTestId("merchant-guide-open-shop").getAttribute("href")).toBe("https://noon.usefermi.com");
    });

    it("copies the whole address, not the short one on show", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
        show();
        fireEvent.click(screen.getByTestId("merchant-guide-copy-link"));
        await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://noon.usefermi.com"));
    });

    it("makes no code from an address that may still change", () => {
        shop.resolved = false;
        show();
        expect(screen.getByTestId("shop").textContent).toBe("");
        expect(toDataURL).not.toHaveBeenCalled();
    });

    it("has no code to scan on the phone itself", () => {
        phone.is = true;
        show();
        expect(screen.queryByTestId("merchant-guide-done-code")).toBeNull();
        expect(toDataURL).not.toHaveBeenCalled();
    });

    it("goes on to the first order, or leaves it for later", () => {
        const calls = show();
        fireEvent.click(screen.getByTestId("merchant-guide-done-first-order"));
        fireEvent.click(screen.getByTestId("merchant-guide-done-close"));
        expect(calls.onFirstOrder).toHaveBeenCalledTimes(1);
        expect(calls.onClose).toHaveBeenCalledTimes(1);
    });
});

/** A clip's length in ms, from its mp4 movie header (mvhd: version, flags, then times, timescale and duration). */
function clipMs(name: string): number {
    const file = readFileSync(resolve(__dirname, "../../public/onboarding", `${name}.mp4`));
    const at = file.indexOf("mvhd");
    const wide = file[at + 4] === 1;
    const timescale = file.readUInt32BE(at + (wide ? 24 : 16));
    const duration = wide ? Number(file.readBigUInt64BE(at + 28)) : file.readUInt32BE(at + 20);
    return (duration / timescale) * 1000;
}

const opening = () => screen.queryByTestId("merchant-guide-done-opening");
const firstOrder = () => screen.getByTestId("merchant-guide-done-first-order");
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** The film's fade-out runs on animation frames, which the faked timers hold back. */
const filmGone = async () => {
    vi.useRealTimers();
    await waitFor(() => expect(opening()).toBeNull());
};

describe("GuideDone: the shutter opens the moment", () => {
    beforeEach(() => {
        stubMedia(false);
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    });

    it("plays the shop's shutter over the whole window first, with the card waiting under it", () => {
        show();
        expect(opening()).not.toBeNull();
        expect(document.querySelector("video")?.getAttribute("src")).toBe(`/onboarding/${OPENING_FILM}.mp4`);
        // Nothing on the card can be pressed or reached while the film plays.
        expect(firstOrder().closest("[inert]")).not.toBeNull();
        // The shop is already loading on the phone behind it.
        expect(screen.getByTestId("shop").textContent).toBe("https://noon.usefermi.com");
    });

    it("brings the card in once the whole clip has played, not before", async () => {
        show();
        fireEvent.playing(document.querySelector("video") as HTMLVideoElement);
        wait(OPENING_MS - 1);
        expect(opening()).not.toBeNull();
        wait(1);
        await filmGone();
        expect(firstOrder().closest("[inert]")).toBeNull();
    });

    it("lets a clip that starts late play to its end", async () => {
        show();
        wait(OPENING_START_MS - 500);
        fireEvent.playing(document.querySelector("video") as HTMLVideoElement);
        wait(OPENING_START_MS);
        expect(opening()).not.toBeNull();
        wait(OPENING_MS - OPENING_START_MS);
        await filmGone();
    });

    it("leaves out a clip that cannot start, rather than keep the card waiting", async () => {
        show();
        wait(OPENING_START_MS);
        await filmGone();
        expect(firstOrder().closest("[inert]")).toBeNull();
    });

    it("raises the card's own line over the film once the film moves", () => {
        show();
        const title = document.getElementById("merchant-guide-done-title")?.textContent ?? "";
        expect(title).not.toBe("");
        expect(opening()?.textContent).toBe("");
        fireEvent.playing(document.querySelector("video") as HTMLVideoElement);
        expect(opening()?.textContent).toBe(title);
    });

    it("reads its line out once the card can be seen, never under the film", () => {
        // The line lights word by word on an interval, so that is held back too.
        vi.useRealTimers();
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
        show();
        const lit = () => document.querySelectorAll('.merchant-guide-word[data-lit="true"]').length;
        fireEvent.playing(document.querySelector("video") as HTMLVideoElement);
        wait(OPENING_MS - 1);
        expect(lit()).toBe(0);
        wait(1);
        wait(1000);
        expect(lit()).toBeGreaterThan(0);
    });

    it("holds the film for the whole clip at its own speed, then lets its last frame land", () => {
        const ms = clipMs(OPENING_FILM);
        expect(OPENING_MS).toBeGreaterThanOrEqual(ms);
        expect(OPENING_MS - ms).toBeLessThanOrEqual(1000);
        for (const file of [`${OPENING_FILM}.mp4`, `${OPENING_FILM}.jpg`, `${OPENING_FILM}-end.jpg`]) {
            expect(existsSync(resolve(__dirname, "../../public/onboarding", file)), file).toBe(true);
        }
    });

    it("has no film on a phone, where the window scrolls", () => {
        phone.is = true;
        show();
        expect(opening()).toBeNull();
        expect(firstOrder().closest("[inert]")).toBeNull();
    });

    it("has no film when less motion is asked", () => {
        stubMedia(true);
        show();
        expect(opening()).toBeNull();
        expect(firstOrder().closest("[inert]")).toBeNull();
    });
});
