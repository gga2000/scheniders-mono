// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { spreadTheme } from "../../../packages/ui/src/spread-theme";

const page = document.documentElement;
const button = document.createElement("button");
const animate = vi.fn();
let calm = false;

beforeEach(() => {
    calm = false;
    animate.mockClear();
    vi.stubGlobal("matchMedia", () => ({ matches: calm }));
    page.animate = animate;
});
afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, "startViewTransition");
});

/** The browser's part: runs the change, then says the two pictures are ready. */
function giveTransitions() {
    let finish = () => {};
    const finished = new Promise<void>((done) => { finish = done; });
    const start = vi.fn((change: () => void) => {
        change();
        return { ready: Promise.resolve(), finished };
    });
    Object.assign(document, { startViewTransition: start });
    return { start, finish: async () => { finish(); await finished; await Promise.resolve(); } };
}

describe("spreadTheme", () => {
    it("just changes where the browser can't, with nowhere to open from, or when motion is off", () => {
        const change = vi.fn();
        spreadTheme(button, "dark", change);
        expect(change).toHaveBeenCalledTimes(1);

        const { start } = giveTransitions();
        spreadTheme(null, "dark", change);
        calm = true;
        spreadTheme(button, "dark", change);
        expect(change).toHaveBeenCalledTimes(3);
        expect(start).not.toHaveBeenCalled();
        expect(page.dataset.themeSpread).toBeUndefined();
    });

    it("opens the dark page over the light one, from the button", async () => {
        const { finish } = giveTransitions();
        const change = vi.fn();
        spreadTheme(button, "dark", change);
        expect(change).toHaveBeenCalledTimes(1);
        expect(page.dataset.themeSpread).toBe("dark");
        await vi.waitFor(() => expect(animate).toHaveBeenCalled());
        const [{ clipPath }, options] = animate.mock.calls[0];
        expect(clipPath[0]).toMatch(/^circle\(0/);
        expect(options.pseudoElement).toBe("::view-transition-new(root)");
        await finish();
        expect(page.dataset.themeSpread).toBeUndefined();
    });

    it("draws the dark page back into the button on the way to light", async () => {
        giveTransitions();
        spreadTheme(button, "light", () => {});
        await vi.waitFor(() => expect(animate).toHaveBeenCalled());
        const [{ clipPath }, options] = animate.mock.calls[0];
        expect(clipPath[1]).toMatch(/^circle\(0/);
        expect(options.pseudoElement).toBe("::view-transition-old(root)");
    });
});
