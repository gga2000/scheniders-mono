import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import { fakeSessionClient, TEST_USER, TEST_USER_ID, type SessionOptions } from "@/lib/testing/signed-in-session";

const CHALLENGE_ID = "66666666-6666-4666-8666-666666666666";
const PROOF_ID = "55555555-5555-4555-8555-555555555555";

let session = fakeSessionClient();
let proofHolds = false;
let fake = fakeServiceClient((call) => respond(call));

function respond(call: FakeCall): FakeResult {
    if (call.table === "auth_step_up_proofs" && call.op === "select") return { data: proofHolds ? [{ id: PROOF_ID }] : [] };
    if (call.table === "user_passkeys") return { data: [] };
    if (call.table === "passkey_challenges" && call.op === "insert") return { data: { id: CHALLENGE_ID } };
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
        new NextRequest("https://app.test/api/auth/passkey/register/options", {
            method: "POST",
            headers: { "content-type": "application/json", ...headers },
            body: body === undefined ? undefined : JSON.stringify(body),
        }),
    );
}

function signIn(options: SessionOptions) {
    session = fakeSessionClient(options);
}
const challengesSaved = () => fake.calls.filter((call) => call.table === "passkey_challenges" && call.op === "insert");

beforeEach(() => {
    signIn({});
    proofHolds = false;
    fake = fakeServiceClient((call) => respond(call));
});

describe("POST /api/auth/passkey/register/options (audit A-03)", () => {
    it("asks a session that has not just proved itself to do so, and starts nothing", async () => {
        // A computer (QR) sign-in, a passkey sign-in or an email link: none just typed the password.
        const res = await post({});
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ success: false, error: "step_up_required" });
        expect(challengesSaved()).toEqual([]);
    });

    it("offers a passkey right after a password sign-in, with no body at all", async () => {
        signIn({ passwordSignedInAt: Date.now() - 30_000 });
        const res = await post();
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.data.challenge_id).toBe(CHALLENGE_ID);
        expect(challengesSaved()[0]?.payload).toMatchObject({ purpose: "register", user_id: TEST_USER_ID });
    });

    it("takes a live step-up proof for this session without spending it (verify spends it)", async () => {
        proofHolds = true;
        const res = await post({ step_up_token: "tok" });
        expect(res.status).toBe(200);
        expect(fake.calls.some((call) => call.table === "auth_step_up_proofs" && call.op === "update")).toBe(false);

        proofHolds = false;
        expect((await post({ step_up_token: "spent-or-someone-elses" })).status).toBe(403);
    });

    it("refuses a cross-site write, a malformed body, no session and a support view", async () => {
        signIn({ passwordSignedInAt: Date.now() });
        expect((await post({}, { origin: "https://shop1.app.test", "sec-fetch-site": "same-site" })).status).toBe(403);
        expect((await post({ step_up_token: 5 })).status).toBe(422);
        signIn({ user: null });
        expect((await post({})).status).toBe(401);
        signIn({ user: { ...TEST_USER, app_metadata: { support_viewer: true } }, passwordSignedInAt: Date.now() });
        expect((await post({})).status).toBe(403);
        expect(challengesSaved()).toEqual([]);
    });
});
