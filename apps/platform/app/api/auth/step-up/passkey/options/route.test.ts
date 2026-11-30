import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import { fakeSessionClient, TEST_USER, TEST_USER_ID } from "@/lib/testing/signed-in-session";

const consumeRateLimit = vi.fn();
const CHALLENGE_ID = "66666666-6666-4666-8666-666666666666";

let session = fakeSessionClient();
let passkeys: { credential_id: string; transports: string[] }[] = [];
let fake = fakeServiceClient((call) => respond(call));

function respond(call: FakeCall): FakeResult {
    if (call.table === "user_passkeys") return { data: passkeys };
    if (call.table === "passkey_challenges" && call.op === "insert") return { data: { id: CHALLENGE_ID } };
    return {};
}

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => session.client,
    createSupabaseServiceClient: () => fake.client,
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: (...args: unknown[]) => consumeRateLimit(...args),
    rateLimitHeaders: () => ({ "Retry-After": "60" }),
}));

import { NextRequest } from "next/server";
import { POST } from "./route";

function post(headers: Record<string, string> = { origin: "https://app.test", "sec-fetch-site": "same-origin" }) {
    return POST(new NextRequest("https://app.test/api/auth/step-up/passkey/options", { method: "POST", headers }));
}

beforeEach(() => {
    vi.clearAllMocks();
    session = fakeSessionClient();
    passkeys = [{ credential_id: "Y3JlZC0x", transports: ["internal", "made-up"] }];
    fake = fakeServiceClient((call) => respond(call));
    consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 19, resetAt: null, retryAfterSeconds: 0 });
});

describe("POST /api/auth/step-up/passkey/options", () => {
    it("asks for a signature from one of this user's own passkeys, and keeps the challenge for this user", async () => {
        const res = await post();
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.data.challenge_id).toBe(CHALLENGE_ID);
        expect(body.data.options).toMatchObject({
            rpId: "app.test",
            userVerification: "required",
            allowCredentials: [{ id: "Y3JlZC0x", type: "public-key", transports: ["internal"] }],
        });
        const listed = fake.calls.find((call) => call.table === "user_passkeys");
        expect(listed?.filters).toContainEqual({ method: "eq", args: ["user_id", TEST_USER_ID] });
        const saved = fake.calls.find((call) => call.table === "passkey_challenges" && call.op === "insert");
        expect(saved?.payload).toEqual({ challenge: body.data.options.challenge, purpose: "step_up", user_id: TEST_USER_ID });
    });

    it("says so when the account has no passkey to prove itself with", async () => {
        passkeys = [];
        const res = await post();
        expect(res.status).toBe(409);
        expect(await res.json()).toMatchObject({ error: "no_passkey" });
    });

    it("refuses a cross-site write, no session, a support view, and too many asks", async () => {
        expect((await post({ origin: "https://shop1.app.test", "sec-fetch-site": "same-site" })).status).toBe(403);
        session = fakeSessionClient({ user: null });
        expect((await post()).status).toBe(401);
        session = fakeSessionClient({ user: { ...TEST_USER, app_metadata: { support_viewer: true } } });
        expect((await post()).status).toBe(403);
        session = fakeSessionClient();
        consumeRateLimit.mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 60 });
        expect((await post()).status).toBe(429);
        expect(fake.calls.some((call) => call.table === "passkey_challenges")).toBe(false);
    });
});
