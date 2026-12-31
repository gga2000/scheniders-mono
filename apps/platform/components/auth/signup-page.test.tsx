import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { SignupStage as Stage } from "@/app/(auth)/signup/signup-stage";

const jar = vi.hoisted(() => new Map<string, string>());
const browser = vi.hoisted(() => ({ userAgent: "" }));
vi.mock("next/headers", () => ({
    cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined) }),
    headers: async () => new Headers({ "user-agent": browser.userAgent }),
}));
const readGoogleOwner = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/google-owner", () => ({ readGoogleOwner }));
vi.mock("@/components/auth/fermi-signup-pixel", () => ({ FermiSignupPixel: () => null }));
const openSignupStart = vi.hoisted(() => vi.fn());
vi.mock("@/lib/signup-start", () => ({ openSignupStart }));
const stage = vi.hoisted(() => vi.fn());
vi.mock("@/app/(auth)/signup/signup-stage", () => ({
    SignupStage: (props: unknown) => {
        stage(props);
        return null;
    },
}));

import { KEPT_ANSWERS_COOKIE } from "@/lib/signup-kept-answers";
import SignupPage from "@/app/(auth)/signup/page";

/** What the page opens the form with. */
async function opened(params: Record<string, string>): Promise<Parameters<typeof Stage>[0]> {
    render(await SignupPage({ searchParams: Promise.resolve(params) }));
    return stage.mock.lastCall?.[0];
}

beforeEach(() => {
    jar.clear();
    stage.mockClear();
    browser.userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    openSignupStart.mockReset().mockResolvedValue(null);
    readGoogleOwner.mockReset().mockResolvedValue({ userId: "u1", email: "owner@gmail.com" });
});
afterEach(cleanup);

describe("the sign-up page", () => {
    it("opens with usefermi.com's answers, and looks nobody up", async () => {
        const { handover, google } = await opened({ name: "Noon", sells: "clothing" });
        expect(handover).toMatchObject({ name: "Noon", sells: ["clothing"] });
        expect(google).toEqual({ offered: true, email: null, failed: false });
        expect(readGoogleOwner).not.toHaveBeenCalled();
    });

    it("opens on the way back from Google with the account and the answers kept", async () => {
        jar.set(KEPT_ANSWERS_COOKIE, new URLSearchParams({ name: "Noon", sells: "clothing", slug: "noon", phone: "", city: "بغداد" }).toString());
        const { handover, google } = await opened({ google: "account" });
        expect(handover).toEqual({ name: "Noon", sells: ["clothing"], slug: "noon", phone: "", city: "بغداد" });
        expect(google).toEqual({ offered: true, email: "owner@gmail.com", failed: false });
    });

    it("opens a come-back link with the answers of that visit, and an old one like any other page", async () => {
        const answers = { name: "Noon", sells: ["clothing"], slug: "noon", phone: "07701234567", city: "" };
        openSignupStart.mockResolvedValue({ id: "visit", answers });
        expect(await opened({ back: "visit" })).toMatchObject({ startId: "visit", handover: answers });
        expect(openSignupStart).toHaveBeenCalledWith("visit");
        openSignupStart.mockResolvedValue(null);
        expect(await opened({ back: "old" })).toMatchObject({ startId: null, handover: { name: "", phone: "" } });
    });

    it("asks for an email again when no Google account is held any more", async () => {
        readGoogleOwner.mockResolvedValue(null);
        expect((await opened({ google: "account" })).google.email).toBeNull();
    });

    it("knows of a Google that let nobody in", async () => {
        expect((await opened({ google: "failed" })).google).toEqual({ offered: true, email: null, failed: true });
        expect(readGoogleOwner).not.toHaveBeenCalled();
    });

    it("offers no Google inside another app, where Google signs nobody in", async () => {
        browser.userAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 360.0.0.0";
        expect((await opened({})).google.offered).toBe(false);
    });
});
