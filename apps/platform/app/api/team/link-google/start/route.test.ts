import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const ADMIN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STAFF = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TENANT = "22222222-2222-4222-8222-222222222222";

let answer: (call: FakeCall) => FakeResult = () => ({});
let fake = fakeServiceClient((call) => answer(call));

vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: async (token: string) => (token === "bad" ? { user: null, error: "bad" } : { user: { id: ADMIN }, error: null }),
    createSupabaseServiceClient: () => fake.client,
}));
vi.mock("@/lib/auth/active-tenant-role", () => ({ activeTenantRole: async () => "admin" }));
vi.mock("@/lib/auth/link-target", () => ({ linkTargetAllowed: async () => true }));
vi.mock("@/lib/billing/lock-refusal", () => ({ billingLockRefusal: async () => null }));

import { POST } from "./route";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

const SESSION_ID = "5b7c1d3e-9a2f-4c6b-8e1d-2f3a4b5c6d7e";

/** The admin's bearer token: this session, signed in with the password at `passwordAt` (ms) or by a link. */
function bearer(passwordAt?: number) {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const amr = passwordAt === undefined ? [{ method: "otp", timestamp: 1 }] : [{ method: "password", timestamp: Math.floor(passwordAt / 1000) }];
    return `${part({ alg: "HS256" })}.${part({ sub: ADMIN, session_id: SESSION_ID, amr })}.sig`;
}

function start(extra: Record<string, unknown> = {}, token = bearer(Date.now() - 60_000)) {
    return POST(
        new Request("https://app.example/api/team/link-google/start", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ userId: STAFF, ...extra }),
        }),
    );
}

/** The admin's own row (current shop), and the names read for the bell line. */
function profiles(call: FakeCall): FakeResult {
    if (call.table !== "user_profiles") return {};
    const names = call.filters.some((f) => f.method === "in");
    return names
        ? { data: [{ id: ADMIN, display_name: "Ali", email: "ali@example.com" }, { id: STAFF, display_name: "Sara", email: "sara@example.com" }] }
        : { data: { current_tenant_id: TENANT } };
}

beforeEach(() => {
    answer = profiles;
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

    it("asks for the admin's proof first (R4-AUTH-02): no proof, no link, nothing written", async () => {
        const res = await start({}, bearer());
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: "step_up_required" });
        expect(fake.calls.some((c) => c.table === "account_link_tokens")).toBe(false);
    });

    it("says so when the link could not be written", async () => {
        answer = (call) => {
            if (call.table === "account_link_tokens") return { error: { message: "boom" } };
            return profiles(call);
        };
        const res = await start({}, bearer(Date.now() - 60_000));
        expect(res.status).toBe(400);
    });

    it("writes a bell line naming the admin and the member, and undoes the link when it cannot (R4-AUTH-02)", async () => {
        const res = await start();
        expect(res.status).toBe(200);
        const notice = fake.calls.find((c) => c.table === "notifications");
        expect(notice?.op).toBe("insert");
        expect(notice?.payload).toMatchObject({ tenant_id: TENANT, type: "team.google_link_made", category: "team", audience: "tenant", entity_id: STAFF, actor_name: "Ali", entity_label: "Sara" });

        answer = (call) => {
            if (call.table === "notifications") return { error: { message: "boom" } };
            return profiles(call);
        };
        const failed = await start();
        expect(failed.status).toBe(500);
        expect(fake.calls.some((c) => c.table === "account_link_tokens" && c.op === "delete")).toBe(true);
    });
});
