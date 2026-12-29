import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REEL } from "./reel";
import { SignupCinema } from "./signup-cinema";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));

/** What the templates' own drawings were asked to do: jsdom has no canvas for them to do it on. */
const drawn = vi.hoisted(() => ({ twirl: vi.fn(), say: vi.fn(), water: vi.fn(), write: vi.fn() }));
vi.mock("@scheniders/sections/looks/t7/nafnuf/spinning", () => ({ turningDress: async () => ({ twirl: drawn.twirl, free: vi.fn() }) }));
vi.mock("@scheniders/sections/looks/t6/sandana/watering", () => ({ plantScene: () => ({ say: drawn.say, water: drawn.water, free: vi.fn() }) }));
vi.mock("@scheniders/sections/looks/t9/humra/lipstick", () => ({ lipstickWall: vi.fn() }));
vi.mock("@scheniders/sections/looks/t9/gl", () => ({ loadPhoto: vi.fn() }));
vi.mock("@scheniders/sections/looks/t9/stage", () => ({ drawingIn: drawn.write, titleFont: vi.fn() }));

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
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
    drawn.water.mockImplementation(async (_: number, drunk: () => void) => {
        drunk();
        return true;
    });
});
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const LIFT = 950;
const cinema = (name = "") => <SignupCinema name={name} address={name ? "noon.usefermi.com" : null} />;
const scene = () => screen.getByTestId("signup-cinema").dataset.scene;
/** React draws what a moment changed before the next one is waited for. */
const pass = async (ms: number) => {
    for (const part of [0, ms, 0]) await act(() => vi.advanceTimersByTimeAsync(part));
};
/** On to this shop, past its rise. */
const playTo = async (id: string, from: string = REEL[0].id) => {
    for (const { id: on, ms } of REEL.slice(REEL.findIndex((shop) => shop.id === from))) {
        if (on === id) return pass(LIFT);
        await pass(on === REEL[0].id ? ms : ms - LIFT);
        await pass(LIFT);
    }
};

describe("SignupCinema", () => {
    it("plays the twelve picked shops in their order, each for its own time, and stays on the last", async () => {
        render(cinema());
        const seen = [scene()];
        await pass(0);
        for (const [i, { id, ms }] of REEL.slice(0, -1).entries()) {
            // The rise is part of a scene's time.
            const left = i === 0 ? ms : ms - LIFT;
            await pass(left - 50);
            expect(scene()).toBe(id);
            await pass(50);
            seen.push(scene());
            await pass(LIFT);
        }
        expect(seen).toEqual(["camp", "shave", "bar", "lipstick", "ride", "phones", "dawn", "tools", "car", "dress", "cat", "plant"]);
        await pass(60_000);
        expect(scene()).toBe("plant");
    });

    it("starts, and changes, only once the pictures are here", async () => {
        const waiting: (() => void)[] = [];
        decode = () => new Promise((resolve) => waiting.push(resolve));
        const arrive = () => act(async () => waiting.splice(0).forEach((resolve) => resolve()));
        render(cinema());
        const first = document.querySelector(".sc-on");
        await pass(30_000);
        expect(first?.hasAttribute("data-waits")).toBe(true);
        await arrive();
        expect(first?.hasAttribute("data-waits")).toBe(false);
        await pass(30_000);
        expect(scene()).toBe("camp");
        await arrive();
        expect(scene()).toBe("shave");
    });

    it("puts the name on the shop on screen as it is typed, and on every shop after it, without cutting the film", async () => {
        const { rerender } = render(cinema());
        await pass(1000);
        const foot = () => document.querySelector(".sc-on .sc-foot")?.textContent;
        expect(foot()).toBe("signup.film.ready");
        rerender(cinema("Noon"));
        await pass(0);
        expect(scene()).toBe("camp");
        expect(foot()).toBe("Noonnoon.usefermi.com");
        await pass(REEL[0].ms);
        expect(scene()).toBe("shave");
        expect(foot()).toBe("Noonnoon.usefermi.com");
    });

    it("with less motion stands still on the first shop, at the end of its scene", async () => {
        lessMotion = true;
        render(cinema());
        await pass(60_000);
        expect(scene()).toBe("camp");
        expect(document.querySelectorAll(".sc-scene")).toHaveLength(1);
    });

    it("the dress turns once, when its turn has come", async () => {
        render(cinema());
        await playTo("dress");
        expect(scene()).toBe("dress");
        expect(drawn.twirl).toHaveBeenCalledTimes(1);
    });

    it("the plant is watered three times and then has flowered", async () => {
        render(cinema());
        await playTo("cat");
        // Its first word is painted while it waits its turn.
        expect(drawn.say.mock.calls).toEqual([["اسقيها", false]]);
        expect(drawn.water).not.toHaveBeenCalled();
        await playTo("plant", "cat");
        expect(scene()).toBe("plant");
        expect(drawn.water.mock.calls.map(([to]) => to)).toEqual([1, 2, 3]);
        expect(drawn.say.mock.calls.slice(1)).toEqual([["بعد", true], ["فتحت!", true]]);
    });
});
