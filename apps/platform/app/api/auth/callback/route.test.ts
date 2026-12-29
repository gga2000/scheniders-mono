import { beforeEach, describe, expect, it, vi } from "vitest";

const reportError = vi.fn();
/** What the code exchange answers with; null is a session. */
let exchangeError: { message: string } | null = null;
let opened: { user: object | null; session: object | null } = { user: null, session: null };
const exchangeCodeForSession = vi.fn(async () => ({ data: opened, error: exchangeError }));
/** Who the request's cookies sign in; null for nobody. */
let signedIn: { id: string } | null = { id: "u1" };
const getUser = vi.fn(async () => ({ data: { user: signedIn }, error: signedIn ? null : { message: "Auth session missing!" } }));

vi.mock("@/lib/env", () => ({
    env: { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" },
}));
const provision = vi.hoisted(() => vi.fn());
const recordMailboxProven = vi.hoisted(() => vi.fn());
vi.mock("@/lib/team-provisioning", () => ({ provisionInvitedUserIfNeeded: provision, recordMailboxProven }));
const claim = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/unproven-email", () => ({ claimUnprovenAccount: claim }));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => "service" }));
const hasProfile = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/has-profile", () => ({ hasProfile }));
vi.mock("@/lib/report-error", () => ({ reportError: (...args: unknown[]) => reportError(...args) }));
const refreshSession = vi.fn();
const signOut = vi.fn();
vi.mock("@supabase/ssr", () => ({
    createServerClient: () => ({ auth: { exchangeCodeForSession, getUser, refreshSession, signOut } }),
}));

import { accessTokenWith, TEST_SESSION_ID } from "@/lib/testing/signed-in-session";
import { NextRequest } from "next/server";
import { GET } from "./route";

beforeEach(() => {
    vi.clearAllMocks();
    exchangeError = null;
    opened = { user: null, session: null };
    provision.mockResolvedValue({ provisioned: false, reason: "no-invite-logged" });
    signedIn = { id: "u1" };
    recordMailboxProven.mockResolvedValue(undefined);
    claim.mockResolvedValue(true);
    hasProfile.mockResolvedValue(false);
    refreshSession.mockResolvedValue({ error: null });
    signOut.mockResolvedValue({ error: null });
});

async function callback(query: string): Promise<string | null> {
    const res = await GET(new NextRequest(`https://app.test/api/auth/callback?${query}`));
    return res.headers.get("location");
}

/** What lib/link-google-client.ts asks the auth server to come back to. */
const LINK_RETURN = `link=google&next=${encodeURIComponent("/settings")}`;

async function redirectFor(next: string): Promise<string | null> {
    const url = `https://app.test/api/auth/callback?code=c&next=${encodeURIComponent(next)}`;
    const res = await GET(new NextRequest(url));
    return res.headers.get("location");
}

describe("auth callback next param", () => {
    it("follows a same-site path", async () => {
        expect(await redirectFor("/oauth/consent?authorization_id=1")).toBe(
            "https://app.test/oauth/consent?authorization_id=1",
        );
    });

    it.each(["@evil.com", "//evil.com", "https://evil.com", "/\\evil.com"])("never leaves the site for %s", async (next) => {
        const loc = await redirectFor(next);
        expect(loc).toBe("https://app.test/orders");
    });
});

describe("auth callback after linking Google", () => {
    it("sends a link the auth server refused back to Settings, and reports it with no email or token", async () => {
        // The database's refusal (20261129224828), as the auth server passes it on.
        const loc = await callback(
            `${LINK_RETURN}&error=server_error&error_code=unexpected_failure&error_description=${encodeURIComponent("Error creating identity")}`,
        );
        expect(loc).toBe("https://app.test/settings?google_link=failed");
        expect(exchangeCodeForSession).not.toHaveBeenCalled();
        expect(reportError).toHaveBeenCalledTimes(1);
        expect(reportError.mock.calls[0]?.[1]).toEqual({
            tags: { area: "auth", operation: "identity-link-refused", reason: "auth_server_error", error: "server_error" },
            contexts: {
                identity_link: { reason: "auth_server_error", error: "server_error", error_code: "unexpected_failure", description: "Error creating identity" },
            },
        });
    });

    it("keeps an email or a token-like run out of the report, whatever the query carries", async () => {
        const description = "Identity owner@shop.iq eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlLXZhbHVl refused";
        await callback(`${LINK_RETURN}&error=${encodeURIComponent("<script>")}&error_description=${encodeURIComponent(description)}`);
        const report = JSON.stringify(reportError.mock.calls[0]);
        expect(report).not.toContain("owner@shop.iq");
        expect(report).not.toContain("eyJhbGciOiJIUzI1NiJ9");
        expect(report).not.toContain("<script>");
        expect(reportError.mock.calls[0]?.[1]).toMatchObject({
            tags: { error: "none" },
            contexts: { identity_link: { description: "Identity [email] [redacted] refused", error: null } },
        });
    });

    it("reports nothing for a link error nobody signed in asked for, and still goes to Settings", async () => {
        // Anyone can open the address with an error in it.
        signedIn = null;
        expect(await callback(`${LINK_RETURN}&error=server_error&error_description=x`)).toBe("https://app.test/settings?google_link=failed");
        expect(getUser).toHaveBeenCalledTimes(1);
        expect(reportError).not.toHaveBeenCalled();
    });

    it("sends a link whose code cannot be exchanged back to Settings, reported", async () => {
        exchangeError = { message: "invalid flow state" };
        expect(await callback(`${LINK_RETURN}&code=c`)).toBe("https://app.test/settings?google_link=failed");
        expect(reportError.mock.calls[0]?.[1]).toMatchObject({ tags: { operation: "identity-link-refused", reason: "exchange_failed" } });
    });

    it("follows a link that went through to Settings, with nothing reported", async () => {
        expect(await callback(`${LINK_RETURN}&code=c`)).toBe("https://app.test/settings");
        expect(reportError).not.toHaveBeenCalled();
    });

    it("keeps a failed sign-in on the sign-in page, unreported", async () => {
        expect(await callback(`next=%2Forders&error=access_denied&error_description=${encodeURIComponent("Signups not allowed")}`)).toBe(
            "https://app.test/login",
        );
        exchangeError = { message: "invalid flow state" };
        expect(await callback("code=c&next=%2Forders")).toBe("https://app.test/login");
        expect(reportError).not.toHaveBeenCalled();
    });
});

describe("a team invite taken by signing in with Google (audit S-1)", () => {
    const signIn = (method: string, google: { email: string; email_verified?: boolean } | null) => {
        opened = {
            user: {
                id: "u1",
                email: "hire@example.com",
                email_confirmed_at: "2026-12-24T00:00:00Z",
                identities: google ? [{ provider: "google", identity_data: google }] : [{ provider: "email", identity_data: {} }],
            },
            session: { access_token: accessTokenWith({ session_id: TEST_SESSION_ID, amr: [{ method, timestamp: 1 }] }) },
        };
    };
    const mailbox = async () => {
        await redirectFor("/orders");
        return provision.mock.lastCall?.[0].mailbox;
    };

    it("counts only a Google sign-in with the account's own verified address", async () => {
        const own = { email: "Hire@example.com", email_verified: true };
        signIn("oauth", own);
        expect(await mailbox()).toBe("opened");
        signIn("otp", own);
        expect(await mailbox()).toBe("none");
        signIn("oauth", { email: "other@example.com", email_verified: true });
        expect(await mailbox()).toBe("none");
        signIn("oauth", { email: "hire@example.com" });
        expect(await mailbox()).toBe("none");
        signIn("password", null);
        expect(await mailbox()).toBe("none");
    });

    it("never moves someone who has a shop into another one: that needs the invite's own link", async () => {
        signIn("oauth", { email: "hire@example.com", email_verified: true });
        await redirectFor("/orders");
        expect(provision).toHaveBeenCalledWith(expect.objectContaining({ byInvite: false }));
    });
});

describe("Google signs in to a shop nobody had confirmed the email of", () => {
    const own = { email: "owner@example.com", email_verified: true };
    const open = (google: { email: string; email_verified: boolean } = own, mark: Record<string, unknown> = { email_unproven: true }) => {
        opened = {
            user: {
                id: "u1",
                email: "Owner@example.com",
                email_confirmed_at: "2026-12-25T00:00:00Z",
                app_metadata: mark,
                identities: [{ provider: "google", identity_data: google }],
            },
            session: { access_token: accessTokenWith({ session_id: TEST_SESSION_ID, amr: [{ method: "oauth", timestamp: 1 }] }) },
        };
    };

    it("takes the shop back from whoever signed up with this address, before letting anyone in", async () => {
        signedIn = null;
        open();
        expect(await redirectFor("/orders")).toBe("https://app.test/orders");
        expect(claim).toHaveBeenCalledWith("service", "u1", TEST_SESSION_ID);
        expect(recordMailboxProven).not.toHaveBeenCalled();
        expect(refreshSession).toHaveBeenCalledTimes(1);
    });

    it("only confirms the email when this browser was in the shop already, as after linking Google in Settings", async () => {
        open();
        expect(await callback(`${LINK_RETURN}&code=c`)).toBe("https://app.test/settings");
        expect(recordMailboxProven).toHaveBeenCalledWith("service", "u1", "owner@example.com");
        expect(claim).not.toHaveBeenCalled();
    });

    it("does not take the return from Settings at its word: another account's browser claims", async () => {
        signedIn = { id: "somebody-else" };
        open();
        await callback(`${LINK_RETURN}&code=c`);
        expect(claim).toHaveBeenCalledTimes(1);
        expect(recordMailboxProven).not.toHaveBeenCalled();
    });

    it("lets nobody in when the shop could not be taken back", async () => {
        signedIn = null;
        claim.mockRejectedValue(new Error("db down"));
        open();
        expect(await redirectFor("/orders")).toBe("https://app.test/login");
        expect(signOut).toHaveBeenCalledWith({ scope: "local" });
        expect(provision).not.toHaveBeenCalled();
        expect(reportError).toHaveBeenCalledTimes(1);
    });

    it("leaves a confirmed shop, and a Google account with another address, alone", async () => {
        open(own, {});
        await redirectFor("/orders");
        open({ email: "other@example.com", email_verified: true });
        await redirectFor("/orders");
        expect(claim).not.toHaveBeenCalled();
        expect(recordMailboxProven).not.toHaveBeenCalled();
    });
});

describe("the way back from Google to the sign-up page", () => {
    const SIGNUP = "/signup?google=account";
    const google = { provider: "google", identity_data: { email: "owner@example.com", email_verified: true } };
    const comeBack = (mark: Record<string, unknown> = {}) => {
        opened = {
            user: { id: "u1", email: "owner@example.com", email_confirmed_at: "2026-12-25T00:00:00Z", app_metadata: mark, identities: [google] },
            session: { access_token: accessTokenWith({ session_id: TEST_SESSION_ID, amr: [{ method: "oauth", timestamp: 1 }] }) },
        };
    };

    it("goes on to the page that makes the shop, taking no invite and asking no staff member", async () => {
        comeBack();
        expect(await redirectFor(SIGNUP)).toBe("https://app.test/signup?google=account");
        expect(hasProfile).toHaveBeenCalledWith("service", "u1");
        expect(provision).not.toHaveBeenCalled();
    });

    it("goes into the shop when the account has one", async () => {
        comeBack();
        hasProfile.mockResolvedValue(true);
        expect(await redirectFor(SIGNUP)).toBe("https://app.test/orders");
    });

    it("takes back a shop somebody else opened with this address first", async () => {
        signedIn = null;
        comeBack({ email_unproven: true });
        hasProfile.mockResolvedValue(true);
        expect(await redirectFor(SIGNUP)).toBe("https://app.test/orders");
        expect(claim).toHaveBeenCalledWith("service", "u1", TEST_SESSION_ID);
    });

    it("goes on to the page when the account could not be looked up, which asks again", async () => {
        comeBack();
        hasProfile.mockRejectedValue(new Error("db down"));
        expect(await redirectFor(SIGNUP)).toBe("https://app.test/signup?google=account");
        expect(reportError).toHaveBeenCalledTimes(1);
    });

    it("says nothing to somebody who turned back at Google", async () => {
        // As the live auth server's version sends it.
        expect(await callback(`error=access_denied&error_description=&next=${encodeURIComponent(SIGNUP)}`)).toBe("https://app.test/signup");
    });

    it.each([
        ["the auth server refused", "error=access_denied&error_code=signup_disabled&error_description=x"],
        ["Google's answer could not be used", "error=server_error&error_code=unexpected_failure"],
        ["nothing came back at all", ""],
    ])("stays on the sign-up page, which says so, when %s", async (_why, query) => {
        expect(await callback(`${query}&next=${encodeURIComponent(SIGNUP)}`)).toBe("https://app.test/signup?google=failed");
        expect(reportError).not.toHaveBeenCalled();
    });

    it("stays there too when the code opens nothing", async () => {
        exchangeError = { message: "invalid flow state" };
        expect(await redirectFor(SIGNUP)).toBe("https://app.test/signup?google=failed");
    });
});
