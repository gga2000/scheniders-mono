import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import { fakeSessionClient, TEST_SESSION_ID, TEST_USER, TEST_USER_ID, type SessionOptions } from "@/lib/testing/signed-in-session";

const consumeRateLimit = vi.fn();
const recordPasswordStrength = vi.fn();
const reportOrderError = vi.fn();
const reportError = vi.fn();

let session = fakeSessionClient();
let answer: (call: FakeCall) => FakeResult = () => ({});
let fake = fakeServiceClient((call) => answer(call));

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => session.client,
    createSupabaseServiceClient: () => fake.client,
}));
vi.mock("@/lib/password-reminder", () => ({
    recordPasswordStrength: (...args: unknown[]) => recordPasswordStrength(...args),
}));
const provisionInvitedUserIfNeeded = vi.fn();
const recordMailboxProven = vi.fn();
vi.mock("@/lib/team-provisioning", () => ({
    provisionInvitedUserIfNeeded: (...args: unknown[]) => provisionInvitedUserIfNeeded(...args),
    recordMailboxProven: (...args: unknown[]) => recordMailboxProven(...args),
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: (...args: unknown[]) => consumeRateLimit(...args),
    rateLimitHeaders: () => ({ "Retry-After": "60" }),
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));
vi.mock("@/lib/report-error", () => ({ reportError: (...args: unknown[]) => reportError(...args) }));

import { AuthApiError, AuthWeakPasswordError } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { POST } from "./route";

const GRANT_ID = "44444444-4444-4444-8444-444444444444";
const PROOF_ID = "55555555-5555-4555-8555-555555555555";
const WRITE_ID = "66666666-6666-4666-8666-666666666666";

/** What the database holds for this session: a live email-link grant, a live step-up proof, the passkeys. */
let grant: { method: "recovery" | "invite" } | null = null;
let proof: { token: string } | null = null;
let passkeys: { id: string }[] = [];
let passkeyDeleteError: { message: string } | null = null;

function isGrantSpend(call: FakeCall) {
    return call.table === "auth_step_up_proofs" && call.op === "update" && call.filters.some((f) => f.method === "in");
}
function isProofSpend(call: FakeCall) {
    return call.table === "auth_step_up_proofs" && call.op === "update" && call.filters.some((f) => f.method === "eq" && f.args[0] === "token_hash");
}
function isRelease(call: FakeCall) {
    return call.table === "auth_step_up_proofs" && call.op === "update" && (call.payload as { used_at: unknown }).used_at === null;
}

let permissionError: { message: string } | null = null;
/** Whether the permission row is still there when the route withdraws it; a stored change spent it. */
let permissionUnused = false;
const isPermission = (call: FakeCall) => call.table === "auth_password_writes" && call.op === "insert";
const isSweep = (call: FakeCall) => call.table === "auth_password_writes" && call.op === "delete" && call.filters.some((f) => f.method === "lt");
const isWithdrawal = (call: FakeCall) =>
    call.table === "auth_password_writes" && call.op === "delete" && call.filters.some((f) => f.method === "eq" && f.args[0] === "id");

function respond(call: FakeCall): FakeResult {
    if (isPermission(call)) return permissionError ? { error: permissionError } : { data: [{ id: WRITE_ID }] };
    if (isWithdrawal(call)) return { data: permissionUnused ? [{ id: WRITE_ID }] : [] };
    if (isGrantSpend(call)) return { data: grant ? [{ id: GRANT_ID, method: grant.method }] : [] };
    if (isProofSpend(call)) return { data: proof ? [{ id: PROOF_ID }] : [] };
    if (call.table === "user_passkeys" && call.op === "delete") return passkeyDeleteError ? { error: passkeyDeleteError } : { data: passkeys };
    return {};
}

/** The auth server refused the password before storing it, so the permission is still there. */
function refuseNextChange(error: unknown) {
    permissionUnused = true;
    session.auth.updateUser.mockResolvedValueOnce({ data: { user: null }, error });
}

function signIn(options: SessionOptions) {
    session = fakeSessionClient(options);
}

function request(body: unknown) {
    return new NextRequest("https://app.test/api/auth/password", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://app.test", "sec-fetch-site": "same-origin" },
        body: JSON.stringify(body),
    });
}

describe("POST /api/auth/password", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        grant = null;
        proof = null;
        passkeys = [{ id: "pk-1" }, { id: "pk-2" }];
        passkeyDeleteError = null;
        permissionError = null;
        permissionUnused = false;
        answer = respond;
        fake = fakeServiceClient((call) => answer(call));
        // Most cases: a session that signed in with the password a minute ago.
        signIn({ passwordSignedInAt: Date.now() - 60_000 });
        consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 9, resetAt: null, retryAfterSeconds: 0 });
        recordPasswordStrength.mockResolvedValue(undefined);
    });

    it("sets a weak password on the signed-in account and keeps its reminder", async () => {
        const res = await POST(request({ password: "layla2024" }));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: { weak: true, recovered: false, passkeys_removed: 0 } });
        expect(session.auth.updateUser).toHaveBeenCalledWith({ password: "layla2024" });
        expect(recordPasswordStrength).toHaveBeenCalledWith(fake.client, TEST_USER_ID, "layla2024");
    });

    it("says a stronger password is not weak (its reminder is cleared)", async () => {
        const res = await POST(request({ password: "Layla2024!" }));
        expect(await res.json()).toEqual({ success: true, data: { weak: false, recovered: false, passkeys_removed: 0 } });
    });

    it("refuses a write a store page sends with the app's cookie, before reading the session", async () => {
        // Stores live on <slug>.usefermi.com, the app's own site, so the
        // browser adds the cookie to a store script's request (audit, 29 Nov 2026).
        const res = await POST(
            new NextRequest("https://app.test/api/auth/password", {
                method: "POST",
                headers: { "content-type": "text/plain", origin: "https://shop1.app.test", "sec-fetch-site": "same-site" },
                body: JSON.stringify({ password: "attacker-pass" }),
            }),
        );
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: "cross_site" });
        expect(session.auth.getSession).not.toHaveBeenCalled();
        expect(session.auth.updateUser).not.toHaveBeenCalled();
    });

    it("never gives a look-only support view a password of its own", async () => {
        signIn({ user: { ...TEST_USER, app_metadata: { support_viewer: true } }, passwordSignedInAt: Date.now() });
        const res = await POST(request({ password: "layla2024" }));
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: "support_view" });
        expect(session.auth.updateUser).not.toHaveBeenCalled();
    });

    it("needs a signed-in account", async () => {
        signIn({ user: null });
        const res = await POST(request({ password: "layla2024" }));
        expect(res.status).toBe(401);
        expect(session.auth.updateUser).not.toHaveBeenCalled();
    });

    it("refuses a password shorter than 8 before asking Supabase", async () => {
        const res = await POST(request({ password: "short1" }));
        expect(res.status).toBe(400);
        expect(session.auth.updateUser).not.toHaveBeenCalled();
    });

    it("holds the owner to the change limit", async () => {
        consumeRateLimit.mockResolvedValue({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 60 });
        const res = await POST(request({ password: "layla2024" }));
        expect(res.status).toBe(429);
        expect(session.auth.updateUser).not.toHaveBeenCalled();
    });

    describe("an owner who has not confirmed their email yet (Ali, 25 Dec)", () => {
        const unproven = { ...TEST_USER, app_metadata: { email_unproven: true } };

        it("keeps their password, however fresh the sign-in, and spends no proof", async () => {
            signIn({ user: unproven, passwordSignedInAt: Date.now() });
            proof = { token: "tok" };
            const res = await POST(request({ password: "Layla2024!", step_up_token: "tok" }));
            expect(res.status).toBe(403);
            expect(await res.json()).toMatchObject({ code: "email_unproven" });
            expect(session.auth.updateUser).not.toHaveBeenCalled();
            expect(fake.calls.some(isProofSpend)).toBe(false);
        });

        it("sets a new one through a mailed link, which confirms the email too", async () => {
            signIn({ user: unproven });
            grant = { method: "recovery" };
            const res = await POST(request({ password: "Layla2024!" }));
            expect(res.status).toBe(200);
            expect(recordMailboxProven).toHaveBeenCalledWith(fake.client, TEST_USER_ID, TEST_USER.email);
        });
    });

    describe("step-up (audit A-03)", () => {
        it("asks a session with no proof to prove it is the owner, and changes nothing", async () => {
            // A computer (QR) or passkey sign-in: its token says "otp", like an email link.
            signIn({});
            const res = await POST(request({ password: "Att@cker-2026!x" }));
            expect(res.status).toBe(403);
            expect(await res.json()).toEqual({ success: false, code: "step_up_required" });
            expect(session.auth.updateUser).not.toHaveBeenCalled();
        });

        it("no longer counts a password sign-in older than 10 minutes", async () => {
            signIn({ passwordSignedInAt: Date.now() - 11 * 60_000 });
            const res = await POST(request({ password: "Layla2024!" }));
            expect(res.status).toBe(403);
            expect(session.auth.updateUser).not.toHaveBeenCalled();
        });

        it("takes a proof from /api/auth/step-up for this session, spends it, and keeps the passkeys", async () => {
            signIn({});
            proof = { token: "tok" };
            const res = await POST(request({ password: "Layla2024!", step_up_token: "tok" }));
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true, data: { weak: false, recovered: false, passkeys_removed: 0 } });
            const spend = fake.calls.find(isProofSpend);
            expect(spend?.filters).toContainEqual({ method: "eq", args: ["session_id", TEST_SESSION_ID] });
            expect(fake.calls.some((call) => call.table === "user_passkeys")).toBe(false);
            expect(session.auth.signOut).not.toHaveBeenCalled();
        });

        it("refuses a proof that is spent, run out or another session's", async () => {
            signIn({});
            proof = null;
            const res = await POST(request({ password: "Layla2024!", step_up_token: "tok" }));
            expect(res.status).toBe(403);
            expect(await res.json()).toMatchObject({ code: "step_up_required" });
            expect(session.auth.updateUser).not.toHaveBeenCalled();
        });

        it("lets the forgot-password link set a password without the old one, then signs out the other devices and removes the passkeys", async () => {
            signIn({});
            grant = { method: "recovery" };
            const res = await POST(request({ password: "Layla2024!" }));
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true, data: { weak: false, recovered: true, passkeys_removed: 2 } });
            expect(session.auth.signOut).toHaveBeenCalledTimes(1);
            expect(session.auth.signOut).toHaveBeenCalledWith({ scope: "others" });
            const removal = fake.calls.find((call) => call.table === "user_passkeys");
            expect(removal).toMatchObject({ op: "delete" });
            expect(removal?.filters).toContainEqual({ method: "eq", args: ["user_id", TEST_USER_ID] });
            // The phones and browsers its order alerts went to.
            for (const table of ["app_devices", "chat_push_subscriptions"]) {
                expect(fake.calls.find((call) => call.table === table)).toMatchObject({
                    op: "delete",
                    filters: [{ method: "eq", args: ["user_id", TEST_USER_ID] }],
                });
            }
            // A reset is no answer to an invite: only a person without a shop joins by it.
            expect(provisionInvitedUserIfNeeded).toHaveBeenCalledWith(expect.objectContaining({ byInvite: false }));
            // The grant was spent, so the link cannot set a second password.
            expect(fake.calls.filter(isGrantSpend)).toHaveLength(1);
        });

        it("ends every other way in when a team invite sets the password, then takes the invites", async () => {
            // The admin who made the login may be signed in to it, with a passkey of their own.
            signIn({});
            grant = { method: "invite" };
            const res = await POST(request({ password: "Layla2024!" }));
            expect(await res.json()).toEqual({ success: true, data: { weak: false, recovered: false, passkeys_removed: 2 } });
            expect(session.auth.signOut).toHaveBeenCalledWith({ scope: "others" });
            expect(recordMailboxProven).toHaveBeenCalledWith(fake.client, TEST_USER_ID, "owner@shop.iq");
            expect(provisionInvitedUserIfNeeded).toHaveBeenCalledWith(expect.objectContaining({ id: TEST_USER_ID, byInvite: true, mailbox: "new_password" }));
        });

        it("takes no invite when the proof could not be saved, and still says the password is changed", async () => {
            signIn({});
            grant = { method: "recovery" };
            recordMailboxProven.mockRejectedValueOnce(new Error("db down"));
            expect((await POST(request({ password: "Layla2024!" }))).status).toBe(200);
            expect(provisionInvitedUserIfNeeded).not.toHaveBeenCalled();
            expect(reportOrderError).toHaveBeenCalledTimes(1);
        });

        it("takes no invite when the password was set without a link", async () => {
            expect((await POST(request({ password: "Layla2024!" }))).status).toBe(200);
            expect(recordMailboxProven).not.toHaveBeenCalled();
            expect(provisionInvitedUserIfNeeded).not.toHaveBeenCalled();
        });

        it("says so, and reports it, when the passkeys could not be removed after a reset", async () => {
            signIn({});
            grant = { method: "recovery" };
            passkeyDeleteError = { message: "db down" };
            session.auth.signOut.mockResolvedValueOnce({ error: { message: "timeout" } });
            const res = await POST(request({ password: "Layla2024!" }));
            expect(res.status).toBe(200);
            expect(await res.json()).toMatchObject({ data: { passkeys_removed: null } });
            // The other sessions were not signed out first, and the passkeys stay: both reported.
            expect(reportOrderError).toHaveBeenCalledTimes(2);
            expect(session.auth.updateUser).toHaveBeenCalledTimes(1);
        });

        it("signs the other sessions out before the permission is written, so their tokens cannot ask for a password meanwhile", async () => {
            signIn({});
            grant = { method: "recovery" };
            let writtenBeforeSignOut: FakeCall[] | null = null;
            session.auth.signOut.mockImplementationOnce(async () => {
                writtenBeforeSignOut = [...fake.calls];
                return { error: null };
            });
            expect((await POST(request({ password: "Layla2024!" }))).status).toBe(200);
            expect(writtenBeforeSignOut).not.toBeNull();
            expect((writtenBeforeSignOut ?? []).some(isGrantSpend)).toBe(true);
            expect((writtenBeforeSignOut ?? []).some(isPermission)).toBe(false);
        });

        it("gives the proof back when Supabase refuses the new password, so the owner can try another", async () => {
            signIn({});
            proof = { token: "tok" };
            refuseNextChange(new AuthApiError("same", 422, "same_password"));
            const res = await POST(request({ password: "Layla2024!", step_up_token: "tok" }));
            expect(res.status).toBe(422);
            const release = fake.calls.find(isRelease);
            expect(release?.filters).toEqual([{ method: "eq", args: ["id", PROOF_ID] }]);
        });
    });

    describe("the database's permission for the new password (20261129224752)", () => {
        it("is written for this account and this session once the proof is spent, before the auth server is asked, and withdrawn after", async () => {
            signIn({});
            proof = { token: "tok" };
            let writtenBeforeChange: FakeCall[] = [];
            session.auth.updateUser.mockImplementationOnce(async () => {
                writtenBeforeChange = [...fake.calls];
                return { data: { user: TEST_USER }, error: null };
            });
            expect((await POST(request({ password: "Layla2024!", step_up_token: "tok" }))).status).toBe(200);
            const permission = writtenBeforeChange.find(isPermission);
            expect(permission?.payload).toEqual({ user_id: TEST_USER_ID, session_id: TEST_SESSION_ID });
            expect(writtenBeforeChange.findIndex(isProofSpend)).toBeLessThan(writtenBeforeChange.findIndex(isPermission));
            // The account's expired rows go first.
            const sweep = writtenBeforeChange.find(isSweep);
            expect(sweep?.filters).toContainEqual({ method: "eq", args: ["user_id", TEST_USER_ID] });
            expect(writtenBeforeChange.findIndex(isSweep)).toBeLessThan(writtenBeforeChange.findIndex(isPermission));
            const withdrawals = fake.calls.filter(isWithdrawal);
            expect(withdrawals).toHaveLength(1);
            expect(withdrawals[0]?.filters).toContainEqual({ method: "eq", args: ["id", WRITE_ID] });
            expect(fake.calls.some(isRelease)).toBe(false);
        });

        it("is never written for a session that has not proved itself", async () => {
            signIn({});
            expect((await POST(request({ password: "Layla2024!" }))).status).toBe(403);
            expect(fake.calls.some(isPermission)).toBe(false);
        });

        it("is withdrawn when the auth server refuses the password", async () => {
            refuseNextChange(new AuthApiError("same", 422, "same_password"));
            await POST(request({ password: "Layla2024!" }));
            expect(fake.calls.filter(isWithdrawal)).toHaveLength(1);
        });

        it("is withdrawn, and the proof given back, when the call to the auth server breaks before the change", async () => {
            signIn({});
            proof = { token: "tok" };
            permissionUnused = true;
            session.auth.updateUser.mockRejectedValueOnce(new Error("socket hang up"));
            await expect(POST(request({ password: "Layla2024!", step_up_token: "tok" }))).rejects.toThrow("socket hang up");
            expect(fake.calls.filter(isWithdrawal)).toHaveLength(1);
            expect(fake.calls.find(isRelease)?.filters).toEqual([{ method: "eq", args: ["id", PROOF_ID] }]);
        });

        it("keeps the proof spent when the call breaks after the change spent the permission (it may be stored)", async () => {
            signIn({});
            proof = { token: "tok" };
            permissionUnused = false;
            session.auth.updateUser.mockRejectedValueOnce(new Error("socket hang up"));
            await expect(POST(request({ password: "Layla2024!", step_up_token: "tok" }))).rejects.toThrow("socket hang up");
            expect(fake.calls.filter(isWithdrawal)).toHaveLength(1);
            expect(fake.calls.some(isRelease)).toBe(false);
        });

        it("reports a password the database refused under its own tag, and gives the proof back", async () => {
            signIn({});
            proof = { token: "tok" };
            // What the trigger's 42501 becomes on the way through the auth server.
            refuseNextChange(new AuthApiError("Error during password storage", 500, "unexpected_failure"));
            const res = await POST(request({ password: "Layla2024!", step_up_token: "tok" }));
            expect(res.status).toBe(400);
            expect(await res.json()).toMatchObject({ code: "failed" });
            expect(reportError).toHaveBeenCalledTimes(1);
            expect(reportError.mock.calls[0]?.[1]).toMatchObject({
                tags: { area: "auth", operation: "password-write-refused" },
                contexts: { password_write: { status: 500, via: "step_up", permission_unused: true } },
            });
            expect(fake.calls.find(isRelease)?.filters).toEqual([{ method: "eq", args: ["id", PROOF_ID] }]);
        });

        it("keeps the proof spent after a 5xx when the permission was spent (the change may be stored)", async () => {
            signIn({});
            proof = { token: "tok" };
            session.auth.updateUser.mockResolvedValueOnce({ data: { user: null }, error: new AuthApiError("gateway timeout", 504, undefined) });
            await POST(request({ password: "Layla2024!", step_up_token: "tok" }));
            expect(fake.calls.some(isRelease)).toBe(false);
            expect(reportError.mock.calls[0]?.[1]).toMatchObject({ contexts: { password_write: { permission_unused: false } } });
        });

        it("does not report a password the auth server refused by its own rules", async () => {
            refuseNextChange(new AuthWeakPasswordError("weak", 422, ["pwned"]));
            await POST(request({ password: "12345678" }));
            expect(reportError).not.toHaveBeenCalled();
        });

        it("changes nothing and gives the proof back when it cannot be written", async () => {
            signIn({});
            proof = { token: "tok" };
            permissionError = { message: "db down" };
            await expect(POST(request({ password: "Layla2024!", step_up_token: "tok" }))).rejects.toThrow("password write not allowed");
            expect(session.auth.updateUser).not.toHaveBeenCalled();
            expect(fake.calls.find(isRelease)?.filters).toEqual([{ method: "eq", args: ["id", PROOF_ID] }]);
        });
    });

    it("passes on Supabase's refusals as codes the page words for the owner", async () => {
        permissionUnused = true;
        session.auth.updateUser.mockResolvedValueOnce({ data: { user: null }, error: new AuthWeakPasswordError("weak", 422, ["pwned"]) });
        let res = await POST(request({ password: "12345678" }));
        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({ code: "weak_password", reasons: ["pwned"] });

        session.auth.updateUser.mockResolvedValueOnce({ data: { user: null }, error: new AuthApiError("same", 422, "same_password") });
        res = await POST(request({ password: "layla2024" }));
        expect(await res.json()).toMatchObject({ code: "same_password" });

        session.auth.updateUser.mockResolvedValueOnce({ data: { user: null }, error: new AuthApiError("reauth", 400, "reauthentication_needed") });
        res = await POST(request({ password: "layla2024" }));
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: "reauthentication_needed" });
        expect(recordPasswordStrength).not.toHaveBeenCalled();
        // A fresh sign-in spent nothing, so there is nothing to give back.
        expect(fake.calls.some(isRelease)).toBe(false);
    });

    it("reports a reminder that could not be saved, and still tells the owner the password changed", async () => {
        recordPasswordStrength.mockRejectedValue(new Error("db down"));
        const res = await POST(request({ password: "layla2024" }));
        expect(res.status).toBe(200);
        expect(reportOrderError).toHaveBeenCalled();
    });
});
