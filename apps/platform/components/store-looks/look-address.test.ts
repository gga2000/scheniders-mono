import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeLook, openLook, turnToLook } from "./look-address";

const address = () => window.location.pathname + window.location.search;

beforeEach(() => window.history.replaceState(null, "", "/store/looks"));
afterEach(() => vi.unstubAllGlobals());

describe("closing a look", () => {
    it("goes back by the page's own steps: pages walked to inside the framed shop are steps of the browser's too", () => {
        const navigation = { back: vi.fn() };
        vi.stubGlobal("navigation", navigation);
        const back = vi.spyOn(window.history, "back");
        openLook("t1_boxes", false);
        turnToLook("t1_lapis", true);
        expect(address()).toBe("/store/looks?look=t1_lapis&shop=mine");
        closeLook();
        expect(navigation.back).toHaveBeenCalledTimes(1);
        expect(back).not.toHaveBeenCalled();
        back.mockRestore();
    });

    it("stays on the page when the look was opened by a link: there is no wall behind it", () => {
        const navigation = { back: vi.fn() };
        vi.stubGlobal("navigation", navigation);
        window.history.replaceState(null, "", "/store/looks?look=t2_volt");
        turnToLook("t2_volt", true);
        closeLook();
        expect(navigation.back).not.toHaveBeenCalled();
        expect(address()).toBe("/store/looks");
    });

    it("shows the wall in a browser that cannot tell its steps apart", () => {
        openLook("t1_boxes", false);
        closeLook();
        expect(address()).toBe("/store/looks");
    });
});
