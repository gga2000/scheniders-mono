import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const router = vi.hoisted(() => ({ back: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { useWayBack } from "./use-way-back";

/** The bar stays mounted while the pages under it change. */
function visit(first: string) {
    const { result, rerender } = renderHook(({ path }) => useWayBack(path, "/more"), { initialProps: { path: first } });
    return { goTo: (path: string) => rerender({ path }), press: () => result.current() };
}

beforeEach(() => {
    router.back.mockClear();
    router.push.mockClear();
});

describe("the phone's back arrow", () => {
    it("goes up a page when the app was opened right here", () => {
        visit("/customers").press();
        expect(router.push).toHaveBeenCalledWith("/more");
        expect(router.back).not.toHaveBeenCalled();
    });

    it("goes back to the page it came from", () => {
        const { goTo, press } = visit("/dashboard");
        goTo("/customers");
        press();
        expect(router.back).toHaveBeenCalledOnce();
        expect(router.push).not.toHaveBeenCalled();
    });

    it("never leaves the app: once back on the first page, it goes up", () => {
        const { goTo, press } = visit("/customers");
        goTo("/customers/6f1c");
        goTo("/customers");
        press();
        expect(router.back).not.toHaveBeenCalled();
        expect(router.push).toHaveBeenCalledWith("/more");
    });
});
