// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
const setSession = vi.fn();
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { getSession: () => getSession(), setSession: (session: unknown) => setSession(session) } } }));

import { forgetShopOpening, keepShopOpening, takeShopOpening, takeUpOwnerSession } from "./shop-opening";

const SESSION = { access_token: "a", refresh_token: "r" };

beforeEach(() => {
    getSession.mockResolvedValue({ data: { session: SESSION }, error: null });
    setSession.mockResolvedValue({ data: {}, error: null });
});
afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    sessionStorage.clear();
});

describe("taking up the session the sign-up answer brought", () => {
    it("tells the open app about it, as a sign-in would", async () => {
        expect(await takeUpOwnerSession()).toBe(true);
        expect(setSession).toHaveBeenCalledWith(SESSION);
    });

    it("says so when there is none, or when the line drops", async () => {
        getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
        expect(await takeUpOwnerSession()).toBe(false);
        expect(setSession).not.toHaveBeenCalled();

        setSession.mockResolvedValueOnce({ data: {}, error: new Error("Failed to fetch") });
        expect(await takeUpOwnerSession()).toBe(false);

        getSession.mockRejectedValueOnce(new Error("The lock was taken"));
        expect(await takeUpOwnerSession()).toBe(false);
    });
});

describe("a refresh while the shop opens", () => {
    it("is told once that the shop was opening", () => {
        expect(takeShopOpening()).toBe(false);
        keepShopOpening();
        expect(takeShopOpening()).toBe(true);
        expect(takeShopOpening()).toBe(false);
    });

    it("is not told once the shop is on screen, nor in a tab left there for long", () => {
        keepShopOpening();
        forgetShopOpening();
        expect(takeShopOpening()).toBe(false);

        keepShopOpening();
        vi.useFakeTimers({ now: Date.now() + 11 * 60_000 });
        expect(takeShopOpening()).toBe(false);
    });
});
