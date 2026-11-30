import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import { fakeSessionClient, TEST_SESSION_ID, TEST_USER, TEST_USER_ID, type SessionOptions } from "@/lib/testing/signed-in-session";

const verifyRegistrationResponse = vi.fn();
const CHALLENGE_ID = "66666666-6666-4666-8666-666666666666";
const PROOF_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_USER = "88888888-8888-4888-8888-888888888888";

let session = fakeSessionClient();
let challenge: { challenge: string; user_id: string | null } | null = null;
let proofLive = false;
let fake = fakeServiceClient((call) => respond(call));

function respond(call: FakeCall): FakeResult {
    if (call.table === "passkey_challenges" && call.op === "delete") return { data: challenge };
    if (call.table === "auth_step_up_proofs" && call.op === "update") return { data: proofLive ? [{ id: PROOF_ID }] : [] };
    return {};
}

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => session.client,
    createSupabaseServiceClient: () => fake.client,
}));
vi.mock("@simplewebauthn/server", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@simplewebauthn/server")>()),
    verifyRegistrationResponse: (...args: unknown[]) => verifyRegistrationResponse(...args),
}));

import { NextRequest } from "next/server";
import { POST } from "./route";

const RESPONSE = { id: "Y3JlZC0x", rawId: "Y3JlZC0x", type: "public-key", response: { clientDataJSON: "x", attestationObject: "y" } };

function post(body: Record<string, unknown> = {}, headers: Record<string, string> = { origin: "https://app.test", "sec-fetch-site": "same-origin" }) {
    return POST(
        new NextRequest("https://app.test/api/auth/passkey/register/verify", {
            method: "POST",
            headers: { "content-type": "application/json", ...headers },
            body: JSON.stringify({ challenge_id: CHALLENGE_ID, response: RESPONSE, ...body }),
        }),
    );
}

function signIn(options: SessionOptions) {
    session = fakeSessionClient(options);
}
const passkeysSaved = () => fake.calls.filter((call) => call.table === "user_passkeys" && call.op === "insert");

beforeEach(() => {
    vi.clearAllMocks();
    signIn({});
    challenge = { challenge: "chal", user_id: TEST_USER_ID };
    proofLive = false;
    fake = fakeServiceClient((call) => respond(call));
    verifyRegistrationResponse.mockResolvedValue({
        verified: true,
        registrationInfo: {
            credential: { id: "Y3JlZC0x", publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: ["internal"] },
            credentialDeviceType: "multiDevice",
            credentialBackedUp: true,
        },
    });
});

describe("POST /api/auth/passkey/register/verify (audit A-03)", () => {
    it("stores the passkey once it spends this session's step-up proof", async () => {
        proofLive = true;
        const res = await post({ step_up_token: "tok" });
        expect(res.status).toBe(200);
        const spend = fake.calls.find((call) => call.table === "auth_step_up_proofs" && call.op === "update");
        expect(spend?.filters).toContainEqual({ method: "eq", args: ["session_id", TEST_SESSION_ID] });
        expect(passkeysSaved()).toEqual([expect.objectContaining({ payload: expect.objectContaining({ user_id: TEST_USER_ID, credential_id: "Y3JlZC0x" }) })]);
    });

    it("stores no passkey for a session with no proof, or a proof already spent", async () => {
        let res = await post();
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ success: false, error: "step_up_required" });
        res = await post({ step_up_token: "tok" });
        expect(res.status).toBe(403);
        expect(passkeysSaved()).toEqual([]);
    });

    it("stores it right after a password sign-in, with no proof", async () => {
        signIn({ passwordSignedInAt: Date.now() - 60_000 });
        expect((await post()).status).toBe(200);
        expect(passkeysSaved()).toHaveLength(1);
    });

    it("keeps the proof when the passkey itself does not check out", async () => {
        proofLive = true;
        verifyRegistrationResponse.mockResolvedValueOnce({ verified: false });
        expect((await post({ step_up_token: "tok" })).status).toBe(400);
        expect(fake.calls.some((call) => call.table === "auth_step_up_proofs")).toBe(false);
    });

    it("refuses another user's challenge, a cross-site write, no session and a support view", async () => {
        signIn({ passwordSignedInAt: Date.now() });
        challenge = { challenge: "chal", user_id: OTHER_USER };
        expect((await post()).status).toBe(400);
        challenge = { challenge: "chal", user_id: TEST_USER_ID };
        expect((await post({}, { origin: "https://shop1.app.test", "sec-fetch-site": "same-site" })).status).toBe(403);
        signIn({ user: null });
        expect((await post()).status).toBe(401);
        signIn({ user: { ...TEST_USER, app_metadata: { support_viewer: true } }, passwordSignedInAt: Date.now() });
        expect((await post()).status).toBe(403);
        expect(passkeysSaved()).toEqual([]);
    });
});
