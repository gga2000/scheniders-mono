import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import { fakeSessionClient, TEST_SESSION_ID, TEST_USER, TEST_USER_ID } from "@/lib/testing/signed-in-session";

const verifyAuthenticationResponse = vi.fn();
const CHALLENGE_ID = "66666666-6666-4666-8666-666666666666";
const PASSKEY_ID = "77777777-7777-4777-8777-777777777777";
const OTHER_USER = "88888888-8888-4888-8888-888888888888";

let session = fakeSessionClient();
let challenge: { challenge: string; user_id: string | null } | null = null;
let passkey: Record<string, unknown> | null = null;
let fake = fakeServiceClient((call) => respond(call));

function respond(call: FakeCall): FakeResult {
    if (call.table === "passkey_challenges" && call.op === "delete" && call.filters.some((f) => f.method === "eq" && f.args[0] === "id")) {
        return { data: challenge };
    }
    if (call.table === "user_passkeys" && call.op === "select") return { data: passkey };
    return {};
}

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => session.client,
    createSupabaseServiceClient: () => fake.client,
}));
vi.mock("@simplewebauthn/server", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@simplewebauthn/server")>()),
    verifyAuthenticationResponse: (...args: unknown[]) => verifyAuthenticationResponse(...args),
}));

import { NextRequest } from "next/server";
import { POST } from "./route";

const RESPONSE = { id: "Y3JlZC0x", rawId: "Y3JlZC0x", type: "public-key", response: { clientDataJSON: "x", authenticatorData: "y", signature: "z" } };

function post(body: unknown = { challenge_id: CHALLENGE_ID, response: RESPONSE }, headers: Record<string, string> = { origin: "https://app.test", "sec-fetch-site": "same-origin" }) {
    return POST(
        new NextRequest("https://app.test/api/auth/step-up/passkey/verify", {
            method: "POST",
            headers: { "content-type": "application/json", ...headers },
            body: JSON.stringify(body),
        }),
    );
}

const proofsIssued = () => fake.calls.filter((call) => call.table === "auth_step_up_proofs" && call.op === "insert");

beforeEach(() => {
    vi.clearAllMocks();
    session = fakeSessionClient();
    challenge = { challenge: "chal", user_id: TEST_USER_ID };
    passkey = { id: PASSKEY_ID, user_id: TEST_USER_ID, credential_id: "Y3JlZC0x", public_key: "AQID", counter: 4, transports: ["internal"] };
    fake = fakeServiceClient((call) => respond(call));
    verifyAuthenticationResponse.mockResolvedValue({ verified: true, authenticationInfo: { newCounter: 5 } });
});

describe("POST /api/auth/step-up/passkey/verify", () => {
    it("checks the signature against this user's passkey for this user's challenge, then hands this session a proof", async () => {
        const res = await post();
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.data.step_up_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
        expect(verifyAuthenticationResponse).toHaveBeenCalledWith(
            expect.objectContaining({ expectedChallenge: "chal", expectedOrigin: "https://app.test", expectedRPID: "app.test", requireUserVerification: true }),
        );
        const taken = fake.calls.find((call) => call.table === "passkey_challenges");
        expect(taken?.filters).toContainEqual({ method: "eq", args: ["purpose", "step_up"] });
        const lookup = fake.calls.find((call) => call.table === "user_passkeys" && call.op === "select");
        expect(lookup?.filters).toContainEqual({ method: "eq", args: ["user_id", TEST_USER_ID] });
        const touched = fake.calls.find((call) => call.table === "user_passkeys" && call.op === "update");
        expect(touched?.payload).toMatchObject({ counter: 5 });
        expect(proofsIssued()).toEqual([expect.objectContaining({ payload: expect.objectContaining({ session_id: TEST_SESSION_ID, method: "passkey" }) })]);
    });

    it("refuses another user's challenge, a passkey that is not this user's, and a bad signature", async () => {
        challenge = { challenge: "chal", user_id: OTHER_USER };
        expect((await post()).status).toBe(400);

        challenge = { challenge: "chal", user_id: TEST_USER_ID };
        passkey = null;
        expect((await post()).status).toBe(401);

        passkey = { id: PASSKEY_ID, user_id: TEST_USER_ID, credential_id: "Y3JlZC0x", public_key: "AQID", counter: 4, transports: [] };
        verifyAuthenticationResponse.mockResolvedValueOnce({ verified: false });
        expect((await post()).status).toBe(401);
        verifyAuthenticationResponse.mockRejectedValueOnce(new Error("bad signature"));
        expect((await post()).status).toBe(401);
        expect(proofsIssued()).toEqual([]);
    });

    it("refuses a cross-site write, no session, a support view and a malformed body", async () => {
        expect((await post(undefined, { origin: "https://shop1.app.test", "sec-fetch-site": "same-site" })).status).toBe(403);
        session = fakeSessionClient({ user: null });
        expect((await post()).status).toBe(401);
        session = fakeSessionClient({ user: { ...TEST_USER, app_metadata: { support_viewer: true } } });
        expect((await post()).status).toBe(403);
        session = fakeSessionClient();
        expect((await post({ challenge_id: "nope", response: RESPONSE })).status).toBe(422);
        expect(verifyAuthenticationResponse).not.toHaveBeenCalled();
    });
});
