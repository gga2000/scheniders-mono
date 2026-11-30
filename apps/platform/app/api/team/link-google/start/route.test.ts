import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const ADMIN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STAFF = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TENANT = "22222222-2222-4222-8222-222222222222";

let answer: (call: FakeCall) => FakeResult = () => ({});
let fake = fakeServiceClient((call) => answer(call));

vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: async (token: string) => (token === "good" ? { user: { id: ADMIN }, error: null } : { user: null, error: "bad" }),
    createSupabaseServiceClient: () => fake.client,
}));
vi.mock("@/lib/auth/active-tenant-role", () => ({ activeTenantRole: async () => "admin" }));
vi.mock("@/lib/auth/link-target", () => ({ linkTargetAllowed: async () => true }));
vi.mock("@/lib/billing/lock-refusal", () => ({ billingLockRefusal: async () => null }));

import { POST } from "./route";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

function start() {
    return POST(
        new Request("https://app.example/api/team/link-google/start", {
            method: "POST",
            headers: { Authorization: "Bearer good", "Content-Type": "application/json" },
            body: JSON.stringify({ userId: STAFF }),
        }),
    );
}

beforeEach(() => {
    answer = (call) => (call.table === "user_profiles" ? { data: { current_tenant_id: TENANT } } : {});
    fake = fakeServiceClient((call) => answer(call));
});

describe("POST /api/team/link-google/start", () => {
    it("keeps only the hash of the link's token; the link carries the token itself", async () => {
        const res = await start();
        expect(res.status).toBe(200);
        const body = (await res.json()) as { claimUrl: string };
        const token = new URL(body.claimUrl).searchParams.get("token") ?? "";
        expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);

        const insert = fake.calls.find((c) => c.table === "account_link_tokens");
        expect(insert?.op).toBe("insert");
        const row = insert?.payload as Record<string, unknown>;
        expect(row.token_hash).toBe(sha256(token));
        expect(row).not.toHaveProperty("token");
        expect(JSON.stringify(row)).not.toContain(token);
        expect(row).toMatchObject({ target_user_id: STAFF, tenant_id: TENANT, created_by: ADMIN, provider: "google" });
    });
});
