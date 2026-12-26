/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = { replace: vi.fn(), prefetch: vi.fn() };
const takeUpOwnerSession = vi.fn<() => Promise<boolean>>();
let filmIsOver: () => void = () => undefined;

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }), useTextDir: () => "rtl" }));
vi.mock("@/components/auth/shop-opens-film", () => ({
    ShopOpensFilm: ({ shopName, onDone }: { shopName: string; onDone: () => void }) => {
        filmIsOver = onDone;
        return <p data-testid="film">{shopName}</p>;
    },
}));
vi.mock("@/lib/shop-opening", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/shop-opening")>()),
    takeUpOwnerSession: () => takeUpOwnerSession(),
}));
vi.mock("@/components/merchant-guide/load-guide", () => ({ loadGuide: () => Promise.resolve(() => null), loadIntro: () => Promise.resolve(() => null) }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import { OverPagesHost, useOverPages } from "@/components/layout/over-pages";
import { takeShopOpening } from "@/lib/shop-opening";
import { EnterNewShop } from "./enter-new-shop";

const afresh = vi.fn();
/** The sign-up page, and the root of the app that outlives it. */
const App = ({ signup = true }: { signup?: boolean }) => (
    <>
        {signup && <EnterNewShop shopName="Noon" />}
        <OverPagesHost />
    </>
);

beforeEach(() => {
    takeUpOwnerSession.mockResolvedValue(true);
    vi.stubGlobal("location", { ...window.location, replace: afresh });
});
afterEach(() => {
    cleanup();
    useOverPages.getState().leave();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    sessionStorage.clear();
});

describe("EnterNewShop: from the last sign-up button into the shop", () => {
    it("plays the film with the shop's name while the session is taken up and the first page is fetched", async () => {
        render(<App />);
        expect(screen.getByTestId("film").textContent).toBe("Noon");
        expect(takeUpOwnerSession).toHaveBeenCalledTimes(1);
        expect(router.prefetch).toHaveBeenCalledWith("/orders");
        await act(async () => undefined);
        expect(router.replace).not.toHaveBeenCalled();
        expect(screen.queryByTestId("signup-shop-opening")).toBeNull();

        await act(async () => filmIsOver());
        expect(router.replace.mock.calls).toEqual([["/orders"]]);
        expect(takeUpOwnerSession).toHaveBeenCalledTimes(1);
        expect(afresh).not.toHaveBeenCalled();
    });

    it("waits for the session when the film is over first, and says that the shop is on its way", async () => {
        let takenUp: (yes: boolean) => void = () => undefined;
        takeUpOwnerSession.mockReturnValue(new Promise((resolve) => (takenUp = resolve)));
        render(<App />);
        await act(async () => filmIsOver());
        expect(router.replace).not.toHaveBeenCalled();
        expect(screen.getByRole("status").textContent).toBe("signup.shop.opening");
        await act(async () => takenUp(true));
        expect(router.replace).toHaveBeenCalledWith("/orders");
    });

    it("loads the first page afresh when the app could not take the session up", async () => {
        takeUpOwnerSession.mockResolvedValue(false);
        render(<App />);
        await act(async () => filmIsOver());
        expect(afresh.mock.calls).toEqual([["/orders"]]);
        expect(router.replace).not.toHaveBeenCalled();
    });

    it("holds the film's last frame over the first page until the welcome film is there", async () => {
        const { rerender } = render(<App />);
        await act(async () => filmIsOver());
        rerender(<App signup={false} />);
        expect(screen.getByTestId("film").textContent).toBe("Noon");
        act(() => useOverPages.getState().leave());
        await waitFor(() => expect(screen.queryByTestId("film")).toBeNull(), { timeout: 2000 });
    });

    it("shows the page itself when no welcome film comes", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        render(<App />);
        await act(async () => filmIsOver());
        act(() => void vi.advanceTimersByTime(7900));
        expect(useOverPages.getState().node).not.toBeNull();
        act(() => void vi.advanceTimersByTime(200));
        expect(useOverPages.getState().node).toBeNull();
        vi.useRealTimers();
    });

    it("lets a refresh go on into the shop only while it is on screen", () => {
        const { unmount } = render(<App />);
        expect(sessionStorage.getItem("fermi.signup.opening")).not.toBeNull();
        unmount();
        expect(takeShopOpening()).toBe(false);
    });
});
