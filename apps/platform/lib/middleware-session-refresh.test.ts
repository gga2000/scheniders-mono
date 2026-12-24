// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * The middleware runs before every page. Its session refresh had no time
 * limit, so a silent auth server held the page itself.
 */

const getClaims = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims } }) }));

const { middleware } = await import("../middleware");
const open = () => middleware(new NextRequest("https://app.test/orders"));

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("session refresh in the middleware", () => {
    it("opens the page after 8 seconds when the auth server never answers, and reports it", async () => {
        vi.useFakeTimers();
        const report = vi.spyOn(console, "error").mockImplementation(() => {});
        getClaims.mockReturnValue(new Promise(() => {}));
        const page = open();
        await vi.advanceTimersByTimeAsync(8_000);
        expect((await page).status).toBe(200);
        expect(report).toHaveBeenCalledWith("[middleware] Session refresh timed out", { path: "/orders" });
    });

    it("any other failure is still thrown", async () => {
        getClaims.mockRejectedValue(new Error("broken key"));
        await expect(open()).rejects.toThrow("broken key");
    });
});
