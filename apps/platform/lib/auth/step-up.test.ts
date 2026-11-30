import { createHash } from "node:crypto";
import { AuthApiError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import { accessTokenWith, fakeSessionClient, TEST_SESSION_ID, TEST_USER, TEST_USER_ID } from "@/lib/testing/signed-in-session";

const signInWithPassword = vi.fn();
const probeSignOut = vi.fn();
const reportOrderError = vi.fn();

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({ auth: { signInWithPassword, signOut: probeSignOut } }),
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));

import {
    bearerStepUpSession,
    checkAccountPassword,
    issueStepUpProof,
    readSignedInSession,
    recordEmailLinkGrant,
    releaseStepUpProof,
    sessionClaims,
    signedInWithPasswordJustNow,
    spendEmailLinkGrant,
    spendFreshProof,
    spendStepUpProof,
    stepUpMethods,
    stepUpProofHolds,
    type SignedInSession,
} from "./step-up";

type ServiceClient = Parameters<typeof issueStepUpProof>[0];
type SessionClient = Parameters<typeof readSignedInSession>[0];

const PROOF_ID = "33333333-3333-4333-8333-333333333333";
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

let answer: (call: FakeCall) => FakeResult = () => ({});
let fake = fakeServiceClient((call) => answer(call));
const service = () => fake.client as unknown as ServiceClient;

const SESSION: SignedInSession = {
    user: TEST_USER as unknown as SignedInSession["user"],
    sessionId: TEST_SESSION_ID,
    passwordSignedInAt: null,
};

function filter(call: FakeCall | undefined, method: string): unknown[][] {
    return (call?.filters ?? []).filter((f) => f.method === method).map((f) => f.args);
}

beforeEach(() => {
    vi.clearAllMocks();
    answer = () => ({});
    fake = fakeServiceClient((call) => answer(call));
});

describe("sessionClaims", () => {
    it("reads the session id and how the session signed in", () => {
        const token = accessTokenWith({ session_id: TEST_SESSION_ID, amr: [{ method: "password", timestamp: 1700000000 }] });
        expect(sessionClaims(token)).toEqual({ session_id: TEST_SESSION_ID, amr: [{ method: "password", timestamp: 1700000000 }] });
    });

    it("names no session for a token that is not a session's", () => {
        expect(sessionClaims("not-a-token")).toBeNull();
        expect(sessionClaims("a.%%%.c")).toBeNull();
        expect(sessionClaims(`x.${Buffer.from(JSON.stringify({ sub: "u" })).toString("base64url")}.y`)).toBeNull();
    });
});

describe("readSignedInSession", () => {
    it("has the auth server check the stored token, then reads its session and its last password sign-in", async () => {
        const at = 1_700_000_000_000;
        const session = fakeSessionClient({ passwordSignedInAt: at });
        const read = await readSignedInSession(session.client as unknown as SessionClient);
        expect(session.auth.getUser).toHaveBeenCalledWith(session.token);
        expect(read).toEqual({ user: TEST_USER, sessionId: TEST_SESSION_ID, passwordSignedInAt: at });
    });

    it("says a link, QR or passkey session never signed in with the password", async () => {
        const read = await readSignedInSession(fakeSessionClient().client as unknown as SessionClient);
        expect(read?.passwordSignedInAt).toBeNull();
    });

    it("is null without a session, and for a token the auth server refuses", async () => {
        const none = fakeSessionClient({ user: null });
        expect(await readSignedInSession(none.client as unknown as SessionClient)).toBeNull();
        expect(none.auth.getUser).not.toHaveBeenCalled();

        const refused = fakeSessionClient();
        refused.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: "session revoked" } });
        expect(await readSignedInSession(refused.client as unknown as SessionClient)).toBeNull();
    });
});

describe("bearerStepUpSession", () => {
    const withBearer = (token: string | null) =>
        new Request("https://app.example/api/team/member-role", token === null ? {} : { headers: { Authorization: `Bearer ${token}` } });

    it("reads the session and its last password sign-in from the bearer token the route just had checked", () => {
        const token = accessTokenWith({ session_id: TEST_SESSION_ID, amr: [{ method: "password", timestamp: 1_700_000_000 }] });
        expect(bearerStepUpSession(withBearer(token), TEST_USER_ID)).toEqual({
            user: { id: TEST_USER_ID },
            sessionId: TEST_SESSION_ID,
            passwordSignedInAt: 1_700_000_000_000,
        });
        const linkSession = accessTokenWith({ session_id: TEST_SESSION_ID, amr: [{ method: "otp", timestamp: 1 }] });
        expect(bearerStepUpSession(withBearer(linkSession), TEST_USER_ID)?.passwordSignedInAt).toBeNull();
    });

    it("names no session without a token, for another user's token, or one with no session", () => {
        const token = accessTokenWith({ session_id: TEST_SESSION_ID });
        expect(bearerStepUpSession(withBearer(null), TEST_USER_ID)).toBeNull();
        expect(bearerStepUpSession(withBearer(token), "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")).toBeNull();
        expect(bearerStepUpSession(withBearer("not-a-token"), TEST_USER_ID)).toBeNull();
        const noSession = `x.${Buffer.from(JSON.stringify({ sub: TEST_USER_ID })).toString("base64url")}.y`;
        expect(bearerStepUpSession(withBearer(noSession), TEST_USER_ID)).toBeNull();
    });
});

describe("spendFreshProof", () => {
    it("lets a password sign-in of moments ago through without spending anything", async () => {
        const fresh = { ...SESSION, passwordSignedInAt: Date.now() - 60_000 };
        expect(await spendFreshProof(service(), fresh, "tok")).toEqual({ proofId: null });
        expect(fake.calls).toEqual([]);
    });

    it("otherwise spends the step-up proof, once, and refuses without one", async () => {
        answer = () => ({ data: [{ id: PROOF_ID }] });
        expect(await spendFreshProof(service(), SESSION, "tok")).toEqual({ proofId: PROOF_ID });
        expect(fake.calls[0]).toMatchObject({ table: "auth_step_up_proofs", op: "update" });
        expect(filter(fake.calls[0], "eq")[0]).toEqual(["token_hash", sha256("tok")]);

        answer = () => ({ data: [] });
        expect(await spendFreshProof(service(), SESSION, "tok")).toBeNull();
        expect(await spendFreshProof(service(), { ...SESSION, passwordSignedInAt: Date.now() - 11 * 60_000 }, undefined)).toBeNull();
    });
});

describe("signedInWithPasswordJustNow", () => {
    const now = 1_700_000_000_000;
    it("counts a password sign-in on this session within 10 minutes, and nothing older", () => {
        expect(signedInWithPasswordJustNow({ ...SESSION, passwordSignedInAt: now - 9 * 60_000 }, now)).toBe(true);
        expect(signedInWithPasswordJustNow({ ...SESSION, passwordSignedInAt: now - 11 * 60_000 }, now)).toBe(false);
        expect(signedInWithPasswordJustNow(SESSION, now)).toBe(false);
    });
});

describe("step-up proofs", () => {
    it("hands out a random token and keeps only its hash, bound to the user and the session, for 5 minutes", async () => {
        const before = Date.now();
        const token = await issueStepUpProof(service(), SESSION, "password");
        expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
        const [sweep, insert] = fake.calls;
        expect(sweep).toMatchObject({ table: "auth_step_up_proofs", op: "delete" });
        expect(filter(sweep, "lt")[0]?.[0]).toBe("expires_at");
        expect(insert).toMatchObject({
            table: "auth_step_up_proofs",
            op: "insert",
            payload: { user_id: TEST_USER_ID, session_id: TEST_SESSION_ID, method: "password", token_hash: sha256(token) },
        });
        expect(JSON.stringify(insert?.payload)).not.toContain(token);
        const expires = Date.parse((insert?.payload as { expires_at: string }).expires_at);
        expect(expires - before).toBeGreaterThanOrEqual(5 * 60_000 - 1000);
        expect(expires - before).toBeLessThanOrEqual(5 * 60_000 + 1000);
        expect(await issueStepUpProof(service(), SESSION, "password")).not.toBe(token);
    });

    it("fails loudly when the proof cannot be saved", async () => {
        answer = (call) => (call.op === "insert" ? { error: { message: "db down" } } : {});
        await expect(issueStepUpProof(service(), SESSION, "passkey")).rejects.toThrow("step-up proof not saved");
    });

    it("checks a proof against its hash, this user, this session, unspent and unexpired, without spending it", async () => {
        answer = () => ({ data: [{ id: PROOF_ID }] });
        expect(await stepUpProofHolds(service(), SESSION, "tok")).toBe(true);
        const [read] = fake.calls;
        expect(read?.op).toBe("select");
        expect(filter(read, "eq")).toEqual([
            ["token_hash", sha256("tok")],
            ["user_id", TEST_USER_ID],
            ["session_id", TEST_SESSION_ID],
        ]);
        expect(filter(read, "is")).toEqual([["used_at", null]]);
        expect(filter(read, "gt")[0]?.[0]).toBe("expires_at");

        answer = () => ({ data: [] });
        expect(await stepUpProofHolds(service(), SESSION, "tok")).toBe(false);
    });

    it("spends a proof in one update, once", async () => {
        answer = () => ({ data: [{ id: PROOF_ID }] });
        expect(await spendStepUpProof(service(), SESSION, "tok")).toBe(PROOF_ID);
        const [spend] = fake.calls;
        expect(spend?.op).toBe("update");
        expect(spend?.payload).toMatchObject({ used_at: expect.any(String) });
        expect(filter(spend, "eq")).toEqual([
            ["token_hash", sha256("tok")],
            ["user_id", TEST_USER_ID],
            ["session_id", TEST_SESSION_ID],
        ]);
        expect(filter(spend, "is")).toEqual([["used_at", null]]);

        // Spent already, another session's, or run out: the update matches nothing.
        answer = () => ({ data: [] });
        expect(await spendStepUpProof(service(), SESSION, "tok")).toBeNull();
    });

    it("gives a proof back after a refused change, and only reports a failure to do so", async () => {
        await releaseStepUpProof(service(), PROOF_ID);
        expect(fake.calls[0]).toMatchObject({ op: "update", payload: { used_at: null } });
        expect(filter(fake.calls[0], "eq")).toEqual([["id", PROOF_ID]]);

        answer = () => ({ error: { message: "db down" } });
        await releaseStepUpProof(service(), PROOF_ID);
        expect(reportOrderError).toHaveBeenCalledTimes(1);
    });
});

describe("email-link grants", () => {
    it("records the reset link opened on this session, with no token, for 30 minutes", async () => {
        const before = Date.now();
        await recordEmailLinkGrant(service(), { userId: TEST_USER_ID, sessionId: TEST_SESSION_ID }, "recovery");
        const insert = fake.calls.find((call) => call.op === "insert");
        expect(insert?.payload).toMatchObject({ user_id: TEST_USER_ID, session_id: TEST_SESSION_ID, method: "recovery" });
        expect(insert?.payload).not.toHaveProperty("token_hash");
        const expires = Date.parse((insert?.payload as { expires_at: string }).expires_at);
        expect(Math.abs(expires - before - 30 * 60_000)).toBeLessThan(1000);
    });

    it("spends only this session's live reset or invite grant", async () => {
        answer = () => ({ data: [{ id: PROOF_ID, method: "invite" }] });
        expect(await spendEmailLinkGrant(service(), SESSION)).toEqual({ id: PROOF_ID, kind: "invite" });
        const [spend] = fake.calls;
        expect(spend?.op).toBe("update");
        expect(filter(spend, "eq")).toEqual([
            ["user_id", TEST_USER_ID],
            ["session_id", TEST_SESSION_ID],
        ]);
        expect(filter(spend, "in")).toEqual([["method", ["recovery", "invite"]]]);

        answer = () => ({ data: [] });
        expect(await spendEmailLinkGrant(service(), SESSION)).toBeNull();
    });
});

describe("stepUpMethods", () => {
    it("says whether the account has a password, a passkey and an email", async () => {
        fake = fakeServiceClient(() => ({ count: 2 }), { rpc: () => ({ data: true }) });
        expect(await stepUpMethods(service(), SESSION.user)).toEqual({ password: true, passkey: true, email: "owner@shop.iq" });
        expect(fake.rpcCalls).toEqual([{ name: "auth_user_has_password", args: { p_user_id: TEST_USER_ID } }]);
        expect(filter(fake.calls[0], "eq")).toEqual([["user_id", TEST_USER_ID]]);

        fake = fakeServiceClient(() => ({ count: 0 }), { rpc: () => ({ data: false }) });
        expect(await stepUpMethods(service(), SESSION.user)).toEqual({ password: false, passkey: false, email: "owner@shop.iq" });
    });

    it("fails loudly when it cannot tell", async () => {
        fake = fakeServiceClient(() => ({}), { rpc: () => ({ error: { message: "no function" } }) });
        await expect(stepUpMethods(service(), SESSION.user)).rejects.toThrow("password lookup failed");
    });
});

describe("checkAccountPassword", () => {
    beforeEach(() => {
        signInWithPassword.mockResolvedValue({ data: { user: { id: TEST_USER_ID } }, error: null });
        probeSignOut.mockResolvedValue({ error: null });
    });

    it("signs in with the account's own email on a client of its own, then ends only that sign-in", async () => {
        expect(await checkAccountPassword(SESSION.user, "Layla2024!")).toBe("ok");
        expect(signInWithPassword).toHaveBeenCalledWith({ email: "owner@shop.iq", password: "Layla2024!" });
        expect(probeSignOut).toHaveBeenCalledWith({ scope: "local" });
    });

    it("tells a wrong password and too many tries apart from a failure", async () => {
        signInWithPassword.mockResolvedValueOnce({ data: { user: null }, error: new AuthApiError("Invalid login credentials", 400, "invalid_credentials") });
        expect(await checkAccountPassword(SESSION.user, "nope")).toBe("wrong");

        signInWithPassword.mockResolvedValueOnce({ data: { user: null }, error: new AuthApiError("rate limited", 429, "over_request_rate_limit") });
        expect(await checkAccountPassword(SESSION.user, "nope")).toBe("too_many");

        signInWithPassword.mockResolvedValueOnce({ data: { user: null }, error: new AuthApiError("boom", 500, "unexpected_failure") });
        await expect(checkAccountPassword(SESSION.user, "nope")).rejects.toThrow("password check failed");
        expect(probeSignOut).not.toHaveBeenCalled();
    });

    it("never says yes for another account or one without an email", async () => {
        signInWithPassword.mockResolvedValueOnce({ data: { user: { id: "someone-else" } }, error: null });
        expect(await checkAccountPassword(SESSION.user, "pw")).toBe("wrong");

        expect(await checkAccountPassword({ ...SESSION.user, email: undefined }, "pw")).toBe("wrong");
        expect(signInWithPassword).toHaveBeenCalledTimes(1);
    });
});
