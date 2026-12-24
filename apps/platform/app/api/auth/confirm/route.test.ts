import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient } from "@/lib/testing/fake-service-client";
import { accessTokenWith, TEST_SESSION_ID, TEST_USER } from "@/lib/testing/signed-in-session";

vi.mock("@/lib/env", () => ({
    env: { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" },
}));
const provision = vi.hoisted(() => vi.fn());
const inviteLinkIsFresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/team-provisioning", () => ({ provisionInvitedUserIfNeeded: provision, inviteLinkIsFresh }));

const verifyOtp = vi.fn();
const signOut = vi.fn();
const reportOrderError = vi.fn();
vi.mock("@supabase/ssr", () => ({
    createServerClient: () => ({ auth: { verifyOtp, signOut } }),
}));
let fake = fakeServiceClient(() => ({}));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => fake.client }));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));

import { NextRequest } from "next/server";
import { GET } from "./route";

async function redirectFor(query: string): Promise<string | null> {
    const res = await GET(new NextRequest(`https://app.test/api/auth/confirm?${query}`));
    return res.headers.get("location");
}

describe("auth confirm (email link) route", () => {
    beforeEach(() => {
        verifyOtp.mockReset();
        provision.mockReset().mockResolvedValue({ provisioned: false, reason: "no-invite-logged" });
        inviteLinkIsFresh.mockReset().mockResolvedValue(true);
        verifyOtp.mockResolvedValue({ data: { user: null }, error: null });
        fake = fakeServiceClient(() => ({}));
        signOut.mockReset();
        signOut.mockResolvedValue({ error: null });
        reportOrderError.mockReset();
    });

    it("verifies a reset link and opens the reset page", async () => {
        expect(await redirectFor("token_hash=h&type=recovery&next=/reset-password")).toBe(
            "https://app.test/reset-password",
        );
        expect(verifyOtp).toHaveBeenCalledWith({ token_hash: "h", type: "recovery" });
    });

    it("sends an expired reset link back to forgot-password", async () => {
        verifyOtp.mockResolvedValue({ data: { user: null }, error: { message: "expired" } });
        expect(await redirectFor("token_hash=h&type=recovery&next=/reset-password")).toBe(
            "https://app.test/forgot-password?link=expired",
        );
    });

    it("rejects an unknown type without calling Supabase", async () => {
        expect(await redirectFor("token_hash=h&type=bogus")).toBe("https://app.test/login?link=used");
        expect(verifyOtp).not.toHaveBeenCalled();
    });

    it("tells login that a sign-up link was already used, so it says so instead of opening another account", async () => {
        verifyOtp.mockResolvedValue({ data: { user: null }, error: { message: "Email link is invalid or has expired" } });
        expect(await redirectFor("token_hash=h&type=email&next=/orders")).toBe("https://app.test/login?link=used");
    });

    it("never leaves the site through next", async () => {
        expect(await redirectFor("token_hash=h&type=signup&next=//evil.com")).toBe("https://app.test/orders");
    });

    it("opens a link to an old dashboard address on the new one before using it", async () => {
        const res = await GET(new NextRequest("https://schenidersapp.xyz/api/auth/confirm?token_hash=h&type=magiclink&next=/orders"));
        expect(res.status).toBe(308);
        expect(res.headers.get("location")).toBe("https://app.usefermi.com/api/auth/confirm?token_hash=h&type=magiclink&next=/orders");
        expect(verifyOtp).not.toHaveBeenCalled();
    });

    describe("the links that may set a password without the old one (audit A-03)", () => {
        const opened = () => ({
            data: { user: TEST_USER, session: { access_token: accessTokenWith({ session_id: TEST_SESSION_ID, amr: [{ method: "otp", timestamp: 1 }] }) } },
            error: null,
        });
        const grants = () => fake.calls.filter((call) => call.table === "auth_step_up_proofs" && call.op === "insert").map((call) => call.payload);

        it("records the reset or invite link against the session it just opened", async () => {
            for (const type of ["recovery", "invite"]) {
                fake = fakeServiceClient(() => ({}));
                verifyOtp.mockResolvedValueOnce(opened());
                await redirectFor(`token_hash=h&type=${type}&next=/reset-password`);
                expect(grants()).toEqual([expect.objectContaining({ user_id: TEST_USER.id, session_id: TEST_SESSION_ID, method: type })]);
            }
        });

        it("records nothing for a sign-in, sign-up or email-change link", async () => {
            for (const type of ["magiclink", "signup", "email", "email_change"]) {
                verifyOtp.mockResolvedValueOnce(opened());
                await redirectFor(`token_hash=h&type=${type}&next=/orders`);
            }
            expect(fake.calls).toEqual([]);
        });

        it("reports a reset link that opened no session, and sends the owner to ask for a new one", async () => {
            verifyOtp.mockResolvedValueOnce({ data: { user: TEST_USER, session: null }, error: null });
            expect(await redirectFor("token_hash=h&type=recovery&next=/reset-password")).toBe("https://app.test/forgot-password?link=expired");
            expect(reportOrderError).toHaveBeenCalledTimes(1);
        });

        it("ends the link's session and asks for a new link when its grant cannot be saved, instead of an error page", async () => {
            fake = fakeServiceClient((call) => (call.op === "insert" ? { error: { message: "db down" } } : {}));
            verifyOtp.mockResolvedValueOnce(opened());
            const res = await GET(new NextRequest("https://app.test/api/auth/confirm?token_hash=h&type=invite&next=/reset-password"));
            expect(res.headers.get("location")).toBe("https://app.test/forgot-password?link=expired");
            expect(res.headers.get("set-cookie")).toBeNull();
            expect(signOut).toHaveBeenCalledWith({ scope: "local" });
            expect(reportOrderError).toHaveBeenCalledTimes(1);
        });
    });

    describe("a team invite on a login someone else may hold (audit S-1)", () => {
        const opened = () => ({
            data: { user: TEST_USER, session: { access_token: accessTokenWith({ session_id: TEST_SESSION_ID, amr: [{ method: "otp", timestamp: 1 }] }) } },
            error: null,
        });
        const mailboxFor = async (type: string) => {
            verifyOtp.mockResolvedValueOnce(opened());
            await redirectFor(`token_hash=h&type=${type}&next=/orders`);
            return provision.mock.lastCall?.[0].mailbox;
        };

        it("says what each link proves about the mailbox", async () => {
            expect(await mailboxFor("invite")).toBe("new_password");
            inviteLinkIsFresh.mockResolvedValueOnce(false);
            expect(await mailboxFor("invite")).toBe("opened");
            expect(await mailboxFor("magiclink")).toBe("opened");
            // Whoever asked for these chose the password, or a new one is set next.
            for (const type of ["signup", "email_change", "recovery"]) {
                expect(await mailboxFor(type)).toBe("none");
                expect(provision.mock.lastCall?.[0].byInvite).toBe(false);
            }
        });

        it("asks whether the invite is fresh before opening it, which stores a password", async () => {
            await mailboxFor("invite");
            expect(inviteLinkIsFresh.mock.invocationCallOrder[0]).toBeLessThan(verifyOtp.mock.invocationCallOrder[0]);
        });

        it("sends the person to set a new password first, and lets that session set it", async () => {
            provision.mockResolvedValueOnce({ provisioned: false, reason: "needs-password" });
            verifyOtp.mockResolvedValueOnce(opened());
            expect(await redirectFor("token_hash=h&type=magiclink&next=/orders")).toBe("https://app.test/reset-password");
            expect(fake.calls.filter((c) => c.op === "insert").map((c) => c.payload)).toEqual([
                expect.objectContaining({ session_id: TEST_SESSION_ID, method: "invite" }),
            ]);
        });
    });
});
