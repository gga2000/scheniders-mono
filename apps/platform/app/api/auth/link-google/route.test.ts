import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import { fakeSessionClient, TEST_SESSION_ID, TEST_USER, TEST_USER_ID, type SessionOptions } from "@/lib/testing/signed-in-session";

const PROOF_ID = "55555555-5555-4555-8555-555555555555";

let session = fakeSessionClient();
/** The proof the next spend finds live; spending it once uses it up. */
let liveProof = false;
let fake = fakeServiceClient((call) => respond(call));

function respond(call: FakeCall): FakeResult {
    if (call.table === "auth_step_up_proofs" && call.op === "update") {
        const spent = liveProof;
        liveProof = false;
        return { data: spent ? [{ id: PROOF_ID }] : [] };
    }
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
const spends = () => fake.calls.filter((call) => call.table === "auth_step_up_proofs" && call.op === "update");

beforeEach(() => {
    signIn({});
    liveProof = false;
    fake = fakeServiceClient((call) => respond(call));
});

describe("POST /api/auth/link-google (a step-up before Google is linked)", () => {
    it("asks a session that has not just proved itself to do so", async () => {
        // A computer (QR) sign-in, a magic link (Flow A) or a passkey sign-in: none just typed the password.
        const res = await post({});
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ success: false, error: "step_up_required" });
        expect(spends()).toEqual([]);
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
    });
});
