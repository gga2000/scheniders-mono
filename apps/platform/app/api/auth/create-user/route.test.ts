import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const TENANT = "11111111-1111-4111-8111-111111111111";
const CALLER = "aaaaaaaa-0000-4000-8000-000000000001";

let respond: (call: FakeCall) => FakeResult;
let fake = fakeServiceClient((call) => respond(call));

/** The limiter's next answers; it allows when none is queued. */
const consumeRateLimit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit, rateLimitHeaders: () => ({ "Retry-After": "60" }) }));
const allowed = { allowed: true, remaining: 9, resetAt: null, retryAfterSeconds: 0 };
const refused = { ...allowed, allowed: false, remaining: 0, retryAfterSeconds: 60 };
beforeEach(() => {
    consumeRateLimit.mockReset().mockResolvedValue(allowed);
});

/** What the server keeps on the caller's account; an owner who has not confirmed their email carries a mark. */
let callerMark: Record<string, unknown> = {};
beforeEach(() => {
    callerMark = {};
});
vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: async () => ({ user: { id: CALLER, app_metadata: callerMark }, error: null }),
    createSupabaseServiceClient: () => fake.client,
}));

vi.mock("@/lib/restrictions", () => ({
    assertNotBlocked: async () => undefined,
    blockedResponseBody: () => ({}),
    TenantBlockedError: class TenantBlockedError extends Error {},
}));

import { POST } from "./route";

const PROOF_ID = "33333333-3333-4333-8333-333333333333";
const SESSION_ID = "5b7c1d3e-9a2f-4c6b-8e1d-2f3a4b5c6d7e";

/** Whether the step-up proof the request carries is live (lib/auth/step-up.ts spends it in one update). */
let proofHolds = true;

/** The caller is an active admin of TENANT; every write succeeds unless overridden. */
function defaultRespond(call: FakeCall): FakeResult {
    if (call.table === "tenant_members" && call.op === "select") return { data: { role: "admin" } };
    if (call.table === "user_profiles" && call.op === "select") return { data: { is_active: true } };
    if (call.table === "auth_step_up_proofs" && call.op === "update") {
        const releasing = (call.payload as { used_at: string | null }).used_at === null;
        return releasing || !proofHolds ? { data: [] } : { data: [{ id: PROOF_ID }] };
    }
    return {};
}

/** The caller's bearer token: a session that did not sign in with the password just now (a link or QR sign-in). */
function bearer() {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return `${part({ alg: "HS256" })}.${part({ sub: CALLER, session_id: SESSION_ID, amr: [{ method: "otp", timestamp: 1 }] })}.sig`;
}

/** Carries a step-up proof unless the body says otherwise (a login made as admin needs one). */
function request(body: Record<string, unknown>) {
    return new Request("http://localhost/api/auth/create-user", {
        method: "POST",
        headers: { Authorization: `Bearer ${bearer()}`, "content-type": "application/json" },
        body: JSON.stringify({ email: "new@example.com", password: "pw-123456", tenantId: TENANT, step_up_token: "tok", ...body }),
    });
}

const proofCalls = (released: boolean) =>
    fake.calls.filter((c) => c.table === "auth_step_up_proofs" && ((c.payload as { used_at: string | null }).used_at === null) === released);

function membershipInsert() {
    return fake.calls.find((c) => c.table === "tenant_members" && c.op === "insert")?.payload as
        | { role: string; tenant_id: string; user_id: string }
        | undefined;
}

function profileUpdate() {
    return fake.calls.find((c) => c.table === "user_profiles" && c.op === "upsert")?.payload as
        | { role: string }
        | undefined;
}

beforeEach(() => {
    proofHolds = true;
    respond = defaultRespond;
    fake = fakeServiceClient((call) => respond(call));
});

it("makes no login for an owner who has not confirmed their email yet, and spends no proof (Ali, 25 Dec)", async () => {
    callerMark = { email_unproven: true };
    const res = await POST(request({ role: "admin" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "email_unproven" });
    expect(fake.created).toEqual([]);
    expect(proofCalls(false)).toEqual([]);
});

describe("POST /api/auth/create-user — a new admin needs a fresh proof (round 3, R3-01)", () => {
    it("refuses a login as admin without a step-up proof, and creates nothing", async () => {
        const res = await POST(request({ role: "admin", step_up_token: undefined }));
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: "step_up_required" });
        expect(fake.created).toEqual([]);
        expect(membershipInsert()).toBeUndefined();
    });

    it("refuses one whose proof is not this session's, spent or run out", async () => {
        proofHolds = false;
        const res = await POST(request({ role: "admin" }));
        expect(res.status).toBe(403);
        expect(fake.created).toEqual([]);
    });

    it("makes the admin with a proof, spent once", async () => {
        const res = await POST(request({ role: "admin" }));
        expect(res.status).toBe(200);
        expect(proofCalls(false)).toHaveLength(1);
        expect(proofCalls(true)).toEqual([]);
    });

    it("gives the proof back when the login could not be made", async () => {
        fake = fakeServiceClient((call) => respond(call), { createUserError: { message: "exists", code: "email_exists" } });
        const res = await POST(request({ role: "admin" }));
        expect(res.status).toBe(409);
        expect(proofCalls(true).map((c) => c.filters)).toEqual([[{ method: "eq", args: ["id", PROOF_ID] }]]);
    });

    it("makes an employee or a viewer with no proof, as before", async () => {
        const res = await POST(request({ role: "viewer", step_up_token: undefined }));
        expect(res.status).toBe(200);
        expect(fake.calls.some((c) => c.table === "auth_step_up_proofs")).toBe(false);
    });
});

describe("POST /api/auth/create-user — caller (F-087)", () => {
    it("refuses an admin whose profile is deactivated, and creates nothing", async () => {
        respond = (call) =>
            call.table === "user_profiles" && call.op === "select"
                ? { data: { is_active: false } }
                : defaultRespond(call);
        const res = await POST(request({ role: "employee" }));
        expect(res.status).toBe(403);
        expect(membershipInsert()).toBeUndefined();
    });
});

describe("POST /api/auth/create-user — membership role", () => {
    it.each([
        ["employee", "employee", "employee"],
        ["viewer", "viewer", "viewer"],
        ["admin", "admin", "admin"],
    ])("role %s → profile %s, tenant_members %s", async (role, profileRole, memberRole) => {
        const res = await POST(request({ role }));
        expect(res.status).toBe(200);
        expect(profileUpdate()?.role).toBe(profileRole);
        expect(membershipInsert()).toMatchObject({ role: memberRole, tenant_id: TENANT, user_id: "new-user-id" });
    });

    it("defaults to an employee profile with an employee membership", async () => {
        const res = await POST(request({}));
        expect(res.status).toBe(200);
        expect(profileUpdate()?.role).toBe("employee");
        expect(membershipInsert()?.role).toBe("employee");
    });

    it("never writes a role outside admin/employee/viewer to tenant_members", async () => {
        for (const role of ["employee", "viewer", "admin", undefined]) {
            fake = fakeServiceClient((call) => respond(call));
            await POST(request(role === undefined ? {} : { role }));
            expect(["admin", "employee", "viewer"]).toContain(membershipInsert()?.role);
        }
    });

    it("writes the profile row itself, since no trigger does", async () => {
        const res = await POST(request({ role: "employee", displayName: "Sara" }));
        expect(res.status).toBe(200);
        expect(fake.calls.find((c) => c.table === "user_profiles" && c.op === "upsert")?.payload).toMatchObject({
            id: "new-user-id",
            email: "new@example.com",
            display_name: "Sara",
            current_tenant_id: TENANT,
        });
    });

    it("undoes the login when the membership insert fails, and does not answer success", async () => {
        respond = (call) =>
            call.table === "tenant_members" && call.op === "insert"
                ? { error: { message: "violates check constraint tenant_members_role_check", code: "23514" } }
                : defaultRespond(call);
        const res = await POST(request({ role: "employee" }));
        const body = (await res.json()) as { success?: boolean };
        expect(res.status).toBe(500);
        expect(body.success).not.toBe(true);
        expect(fake.deletedUsers).toEqual(["new-user-id"]);
    });

    it("undoes the login and skips the membership when the profile write fails", async () => {
        respond = (call) =>
            call.table === "user_profiles" && call.op === "upsert"
                ? { error: { message: "boom" } }
                : defaultRespond(call);
        const res = await POST(request({ role: "employee" }));
        expect(res.status).toBe(500);
        expect(membershipInsert()).toBeUndefined();
        expect(fake.deletedUsers).toEqual(["new-user-id"]);
    });

    it("rejects a short password before creating anything", async () => {
        const res = await POST(request({ password: "short" }));
        expect(res.status).toBe(400);
        expect(fake.created).toHaveLength(0);
    });

    it("still refuses a role outside the allowlist", async () => {
        const res = await POST(request({ role: "super_admin" }));
        expect(res.status).toBe(400);
        expect(membershipInsert()).toBeUndefined();
    });

    it("refuses a caller who is not the tenant's admin", async () => {
        respond = (call) =>
            call.table === "tenant_members" && call.op === "select" ? { data: { role: "employee" } } : defaultRespond(call);
        const res = await POST(request({ role: "employee" }));
        expect(res.status).toBe(403);
        expect(membershipInsert()).toBeUndefined();
    });
});

describe("POST /api/auth/create-user — team seats (Fermi A2)", () => {
    it("a full team is refused before any login is created", async () => {
        fake = fakeServiceClient((call) => respond(call), {
            rpc: (name) => (name === "team_seats" ? { data: { limit: 2, used: 2, members: 2, pending: 0 } } : {}),
        });
        const res = await POST(request({}));
        expect(res.status).toBe(402);
        expect(await res.json()).toMatchObject({ code: "team_limit" });
        expect(fake.created).toEqual([]);
    });

    it("a seat taken meanwhile (database refusal) undoes the login and answers 402", async () => {
        respond = (call) =>
            call.table === "tenant_members" && call.op === "insert"
                ? { error: { message: "team is full", code: "PT402", hint: "TEAM_LIMIT" } }
                : defaultRespond(call);
        fake = fakeServiceClient((call) => respond(call), {
            rpc: (name) => (name === "team_seats" ? { data: { limit: 2, used: 1, members: 1, pending: 0 } } : {}),
        });
        vi.spyOn(console, "error").mockImplementation(() => {});
        const res = await POST(request({}));
        expect(res.status).toBe(402);
        expect(fake.deletedUsers).toEqual(["new-user-id"]);
    });

    it("no cap (Business) creates the member", async () => {
        fake = fakeServiceClient((call) => respond(call), {
            rpc: (name) => (name === "team_seats" ? { data: { limit: null, used: 30, members: 30, pending: 0 } } : {}),
        });
        const res = await POST(request({}));
        expect(res.status).toBe(200);
        expect(membershipInsert()).toMatchObject({ tenant_id: TENANT, user_id: "new-user-id" });
    });

    it("a locked store cannot add members", async () => {
        fake = fakeServiceClient((call) => respond(call), {
            rpc: (name) => (name === "billing_lock_snapshot" ? { data: { locked: true, reason: "unpaid" } } : {}),
        });
        const res = await POST(request({}));
        expect(res.status).toBe(402);
        expect(await res.json()).toMatchObject({ code: "billing_locked" });
        expect(fake.created).toEqual([]);
    });
});

describe("POST /api/auth/create-user — limits", () => {
    it("makes no login once the shop made too many this hour", async () => {
        consumeRateLimit.mockResolvedValueOnce(refused);
        expect((await POST(request({}))).status).toBe(429);
        expect(fake.created).toEqual([]);
    });
});
