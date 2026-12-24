import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const linkTargetAllowed = vi.fn<(admin: unknown, userId: string, tenantId: string) => Promise<boolean>>();
const generateLink = vi.fn();
const getUserById = vi.fn();

let answer: (call: FakeCall) => FakeResult = () => ({});
let fake = fakeServiceClient((call) => answer(call));

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({ ...fake.client, auth: { admin: { generateLink, getUserById } } }),
}));
vi.mock("@/lib/auth/link-target", () => ({
    linkTargetAllowed: (admin: unknown, userId: string, tenantId: string) => linkTargetAllowed(admin, userId, tenantId),
}));

import { GET } from "./route";

const TOKEN = "Zm9vYmFyLWJhei1xdXV4LWNvcmdlLWdyYXVsdC1nYXJwbHk";
const TARGET = "11111111-1111-4111-8111-111111111111";
const TENANT = "22222222-2222-4222-8222-222222222222";
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

function open(token: string | null) {
    const url = new URL("https://app.example/link-google/claim");
    if (token !== null) url.searchParams.set("token", token);
    return GET(new NextRequest(url));
}

function filters(call: FakeCall | undefined, method: string): unknown[][] {
    return (call?.filters ?? []).filter((f) => f.method === method).map((f) => f.args);
}

beforeEach(() => {
    vi.clearAllMocks();
    answer = (call) => {
        if (call.table === "account_link_tokens") return { data: { id: "row-1", target_user_id: TARGET, tenant_id: TENANT } };
        // The profile's copy differs from the account: it must never pick who is signed in.
        if (call.table === "user_profiles") return { data: { email: "someone-else@shop.iq" } };
        return {};
    };
    fake = fakeServiceClient((call) => answer(call));
    linkTargetAllowed.mockResolvedValue(true);
    getUserById.mockResolvedValue({ data: { user: { email: "staff@shop.iq" } }, error: null });
    generateLink.mockResolvedValue({ data: { properties: { action_link: "https://auth.example/verify?x=1" } }, error: null });
});

describe("GET /link-google/claim", () => {
    it("spends the link by the hash of its token, never by the plain token, and signs the employee in", async () => {
        const res = await open(TOKEN);
        expect(res.status).toBe(307);
        expect(res.headers.get("location")).toBe("https://auth.example/verify?x=1");

        const spend = fake.calls.find((c) => c.table === "account_link_tokens");
        expect(spend?.op).toBe("update");
        expect(filters(spend, "eq")).toEqual([["token_hash", sha256(TOKEN)]]);
        expect(filters(spend, "is")).toEqual([["used_at", null]]);
        expect(filters(spend, "gt")[0]?.[0]).toBe("expires_at");
        expect(getUserById).toHaveBeenCalledWith(TARGET);
        expect(generateLink).toHaveBeenCalledWith(expect.objectContaining({ type: "magiclink", email: "staff@shop.iq" }));
    });

    it("sends an unknown, used or expired link to sign-in without a session", async () => {
        answer = () => ({ data: null });
        const res = await open(TOKEN);
        expect(res.headers.get("location")).toBe("https://app.example/login?error=link_expired");
        expect(generateLink).not.toHaveBeenCalled();
    });

    it("refuses a link without a token", async () => {
        const res = await open(null);
        expect(res.headers.get("location")).toBe("https://app.example/login?error=link_invalid");
        expect(fake.calls).toEqual([]);
    });

    it("refuses a target who is no longer a plain member of this shop only", async () => {
        linkTargetAllowed.mockResolvedValueOnce(false);
        const res = await open(TOKEN);
        expect(res.headers.get("location")).toBe("https://app.example/login?error=link_invalid");
        expect(generateLink).not.toHaveBeenCalled();
    });
});
