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
vi.mock("@/lib/team-provisioning", () => ({ provisionInvitedUserIfNeeded: provision }));
vi.mock("@/lib/report-error", () => ({ reportError: (...args: unknown[]) => reportError(...args) }));
vi.mock("@supabase/ssr", () => ({
    createServerClient: () => ({ auth: { exchangeCodeForSession, getUser } }),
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
