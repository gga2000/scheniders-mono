import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import { fakeSessionClient, TEST_SESSION_ID, TEST_USER, TEST_USER_ID, type SessionOptions } from "@/lib/testing/signed-in-session";

const PROOF_ID = "55555555-5555-4555-8555-555555555555";

let session = fakeSessionClient();
/** The proof the next spend finds live; spending it once uses it up. */
let liveProof = false;
let fake = fakeServiceClient((call) => respond(call));
let linkError: { message: string } | null = null;

function respond(call: FakeCall): FakeResult {
    if (call.table === "auth_step_up_proofs" && call.op === "update" && (call.payload as { used_at: unknown }).used_at !== null) {
        const spent = liveProof;
        liveProof = false;
        return { data: spent ? [{ id: PROOF_ID }] : [] };
    }
    if (call.table === "auth_identity_links" && call.op === "insert" && linkError) return { error: linkError };
    return {};
}

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => session.client,
    createSupabaseServiceClient: () => fake.client,
}));

import { NextRequest } from "next/server";
import { POST } from "./route";

function post(body?: unknown, headers: Record<string, string> = { origin: "https://app.test", "sec-fetch-site": "same-origin" }) {
    return POST(
        new NextRequest("https://app.test/api/auth/link-google", {
            method: "POST",
            headers: { "content-type": "application/json", ...headers },
            body: body === undefined ? undefined : JSON.stringify(body),
        }),
    );
}

function signIn(options: SessionOptions) {
    session = fakeSessionClient(options);
}
const spends = () =>
    fake.calls.filter((call) => call.table === "auth_step_up_proofs" && call.op === "update" && (call.payload as { used_at: unknown }).used_at !== null);
const releases = () =>
    fake.calls.filter((call) => call.table === "auth_step_up_proofs" && call.op === "update" && (call.payload as { used_at: unknown }).used_at === null);
const links = () => fake.calls.filter((call) => call.table === "auth_identity_links" && call.op === "insert");

beforeEach(() => {
    signIn({});
    liveProof = false;
    linkError = null;
    fake = fakeServiceClient((call) => respond(call));
});

describe("POST /api/auth/link-google (a step-up before Google is linked)", () => {
    it("asks a session that has not just proved itself to do so", async () => {
        // A computer (QR) sign-in, a magic link (Flow A) or a passkey sign-in: none just typed the password.
        const res = await post({});
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ success: false, error: "step_up_required" });
        expect(spends()).toEqual([]);
        expect(links()).toEqual([]);
    });

    it("spends a live step-up proof of this user on this session, once", async () => {
        liveProof = true;
        const res = await post({ step_up_token: "tok" });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true });
        const spend = spends()[0];
        expect(spend?.filters).toEqual(
            expect.arrayContaining([
                { method: "eq", args: ["user_id", TEST_USER_ID] },
                { method: "eq", args: ["session_id", TEST_SESSION_ID] },
                { method: "is", args: ["used_at", null] },
            ]),
        );

        // The same token again, or one that ran out: refused.
        expect((await post({ step_up_token: "tok" })).status).toBe(403);
    });

    it("lets a session that signed in with the password moments ago link straight away, but not an old one", async () => {
        signIn({ passwordSignedInAt: Date.now() - 60_000 });
        expect((await post()).status).toBe(200);
        signIn({ passwordSignedInAt: Date.now() - 60 * 60_000 });
        expect((await post({})).status).toBe(403);
    });

    it("refuses a cross-site write, a malformed body, no session and a support view", async () => {
        signIn({ passwordSignedInAt: Date.now() });
        expect((await post({}, { origin: "https://shop1.app.test", "sec-fetch-site": "same-site" })).status).toBe(403);
        expect((await post({ step_up_token: 5 })).status).toBe(422);
        signIn({ user: null });
        expect((await post({})).status).toBe(401);
        signIn({ user: { ...TEST_USER, app_metadata: { support_viewer: true } }, passwordSignedInAt: Date.now() });
        const view = await post({});
        expect(view.status).toBe(403);
        expect((await view.json()).error).toBe("support_view");
        expect(spends()).toEqual([]);
        expect(links()).toEqual([]);
    });
});

describe("POST /api/auth/link-google and the database's permission for the link (20261129224828)", () => {
    it("writes it for this account once the proof is spent, after clearing the account's expired ones", async () => {
        liveProof = true;
        expect((await post({ step_up_token: "tok" })).status).toBe(200);
        expect(links()).toEqual([{ table: "auth_identity_links", op: "insert", payload: { user_id: TEST_USER_ID }, filters: [] }]);
        const sweepAt = fake.calls.findIndex((call) => call.table === "auth_identity_links" && call.op === "delete");
        expect(fake.calls[sweepAt]?.filters[0]).toEqual({ method: "eq", args: ["user_id", TEST_USER_ID] });
        expect(fake.calls[sweepAt]?.filters[1]?.method).toBe("lt");
        expect(sweepAt).toBeLessThan(fake.calls.findIndex((call) => call.table === "auth_identity_links" && call.op === "insert"));
        expect(fake.calls.findIndex((call) => spends().includes(call))).toBeLessThan(sweepAt);
    });

    it("writes it for a password sign-in moments ago, which spends no proof", async () => {
        signIn({ passwordSignedInAt: Date.now() - 60_000 });
        expect((await post()).status).toBe(200);
        expect(links()).toHaveLength(1);
        expect(spends()).toEqual([]);
    });

    it("fails, and gives the proof back, when it cannot be written", async () => {
        liveProof = true;
        linkError = { message: "db down" };
        await expect(post({ step_up_token: "tok" })).rejects.toThrow("Google link not allowed: db down");
        expect(releases()[0]?.filters).toEqual([{ method: "eq", args: ["id", PROOF_ID] }]);
    });
});
