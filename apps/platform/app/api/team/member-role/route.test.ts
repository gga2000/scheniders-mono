import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const CALLER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MEMBER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TENANT = "11111111-1111-4111-8111-111111111111";
const SESSION_ID = "5b7c1d3e-9a2f-4c6b-8e1d-2f3a4b5c6d7e";
const PROOF_ID = "33333333-3333-4333-8333-333333333333";
const GRANT_ID = "44444444-4444-4444-8444-444444444444";

type CallerAnswer = { ok: true; userId: string; tenantId: string; role: string; platformAdmin: boolean; readOnly: boolean } | { ok: false; response: NextResponse };
let callerAnswer: CallerAnswer;
let proofHolds = true;
let roleUpdate: FakeResult;
let memberRow: { role: string; status: string } | null = null;

let service = fakeServiceClient(() => ({}));
let asAdmin = fakeServiceClient(() => ({}));
const tokensUsed: string[] = [];

vi.mock("@/lib/auth/require-request-caller", () => ({ requireRequestCaller: async () => callerAnswer }));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => service.client,
    createTypedSupabaseServiceClient: () => service.client,
    createSupabaseServerClientWithToken: (token: string) => {
        tokensUsed.push(token);
        return asAdmin.client;
    },
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));

import { POST } from "./route";

/** The admin's bearer token: this session, signed in with the password at `passwordAt` (ms) or by a link. */
function bearer(passwordAt?: number) {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const amr = passwordAt === undefined ? [{ method: "otp", timestamp: 1 }] : [{ method: "password", timestamp: Math.floor(passwordAt / 1000) }];
    return `${part({ alg: "HS256" })}.${part({ sub: CALLER, session_id: SESSION_ID, amr })}.sig`;
}

function change(body: Record<string, unknown>, token = bearer()) {
    return POST(
        new Request("https://app.example/api/team/member-role", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
            body: JSON.stringify({ userId: MEMBER, ...body }),
        }),
    );
}

function respondService(call: FakeCall): FakeResult {
    if (call.table === "auth_step_up_proofs" && call.op === "update") {
        const releasing = (call.payload as { used_at: string | null }).used_at === null;
        return releasing || !proofHolds ? { data: [] } : { data: [{ id: PROOF_ID }] };
    }
    if (call.table === "team_admin_grants" && call.op === "insert") return { data: [{ id: GRANT_ID }] };
    if (call.table === "tenant_members" && call.op === "select") return { data: memberRow };
    return {};
}

const proofSpends = () => service.calls.filter((c) => c.table === "auth_step_up_proofs" && (c.payload as { used_at: string | null }).used_at !== null);
const proofReleases = () => service.calls.filter((c) => c.table === "auth_step_up_proofs" && (c.payload as { used_at: string | null }).used_at === null);
const grantWrites = () => service.calls.filter((c) => c.table === "team_admin_grants" && c.op === "insert");
const grantDeletes = () => service.calls.filter((c) => c.table === "team_admin_grants" && c.op === "delete" && c.filters.some((f) => f.args[0] === "id"));
const roleUpdates = () => asAdmin.calls.filter((c) => c.table === "tenant_members" && c.op === "update");

beforeEach(() => {
    callerAnswer = { ok: true, userId: CALLER, tenantId: TENANT, role: "admin", platformAdmin: false, readOnly: false };
    proofHolds = true;
    roleUpdate = { data: [{ user_id: MEMBER }] };
    memberRow = null;
    tokensUsed.length = 0;
    service = fakeServiceClient(respondService);
    asAdmin = fakeServiceClient((call) => (call.table === "tenant_members" ? roleUpdate : {}));
});

describe("POST /api/team/member-role", () => {
    it("changes a member to employee or viewer as the admin, in the admin's own shop, with no proof", async () => {
        const res = await change({ role: "viewer" });
        expect(res.status).toBe(200);
        const [update] = roleUpdates();
        expect(update?.payload).toEqual({ role: "viewer" });
        expect(update?.filters).toEqual(
            expect.arrayContaining([
                { method: "eq", args: ["tenant_id", TENANT] },
                { method: "eq", args: ["user_id", MEMBER] },
            ]),
        );
        expect(tokensUsed).toEqual([bearer()]);
        expect(service.calls.some((c) => c.table === "auth_step_up_proofs" || c.table === "team_admin_grants")).toBe(false);
    });

    it("never takes the shop from the request", async () => {
        await change({ role: "viewer", tenantId: "99999999-9999-4999-8999-999999999999" });
        expect(roleUpdates()[0]?.filters).toContainEqual({ method: "eq", args: ["tenant_id", TENANT] });
    });

    it("refuses to make an admin without a proof, and changes nothing", async () => {
        const res = await change({ role: "admin" });
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: "step_up_required" });
        expect(roleUpdates()).toEqual([]);
        expect(grantWrites()).toEqual([]);
    });

    it("refuses a proof that is not this session's, spent or run out", async () => {
        proofHolds = false;
        const res = await change({ role: "admin", step_up_token: "tok" });
        expect(res.status).toBe(403);
        expect(roleUpdates()).toEqual([]);
        expect(grantWrites()).toEqual([]);
    });

    it("with a proof: spends it, writes the database's permission for this shop, member and admin, makes the change, then withdraws the permission", async () => {
        const res = await change({ role: "admin", step_up_token: "tok" });
        expect(res.status).toBe(200);
        expect(proofSpends()[0]?.filters).toEqual(
            expect.arrayContaining([
                { method: "eq", args: ["token_hash", createHash("sha256").update("tok").digest("hex")] },
                { method: "eq", args: ["user_id", CALLER] },
                { method: "eq", args: ["session_id", SESSION_ID] },
            ]),
        );
        expect(grantWrites()[0]?.payload).toEqual({ tenant_id: TENANT, user_id: MEMBER, granted_by: CALLER });
        expect(roleUpdates()[0]?.payload).toEqual({ role: "admin" });
        expect(grantDeletes().map((c) => c.filters)).toEqual([[{ method: "eq", args: ["id", GRANT_ID] }]]);
        expect(proofReleases()).toEqual([]);

        const order = service.calls.map((c) => `${c.table}:${c.op}`);
        expect(order.indexOf("auth_step_up_proofs:update")).toBeLessThan(order.indexOf("team_admin_grants:insert"));
    });

    it("lets a password sign-in of moments ago make an admin without a proof", async () => {
        const res = await change({ role: "admin" }, bearer(Date.now() - 60_000));
        expect(res.status).toBe(200);
        expect(proofSpends()).toEqual([]);
        expect(grantWrites()).toHaveLength(1);
    });

    it("gives the proof back and withdraws the permission when the database refused the change", async () => {
        roleUpdate = { error: { message: "only a platform administrator can change a platform administrator", code: "42501" } };
        const res = await change({ role: "admin", step_up_token: "tok" });
        expect(res.status).toBe(403);
        expect(grantDeletes()).toHaveLength(1);
        expect(proofReleases().map((c) => c.filters)).toEqual([[{ method: "eq", args: ["id", PROOF_ID] }]]);
    });

    it("says so when the member is not in this shop (RLS hides the row), and gives the proof back", async () => {
        roleUpdate = { data: [] };
        const res = await change({ role: "admin", step_up_token: "tok" });
        expect(res.status).toBe(404);
        expect(proofReleases()).toHaveLength(1);
    });

    it("refuses the admin's own role, a role outside the list, and a caller who is not an admin", async () => {
        expect((await change({ userId: CALLER, role: "viewer" })).status).toBe(403);
        expect((await change({ role: "super_admin" })).status).toBe(400);
        expect((await change({ userId: "not-a-uuid", role: "viewer" })).status).toBe(400);
        callerAnswer = { ok: false, response: NextResponse.json({ success: false, error: "This action requires an administrator." }, { status: 403 }) };
        expect((await change({ role: "viewer" })).status).toBe(403);
        expect(roleUpdates()).toEqual([]);
    });

    describe("taking an admin's access away (R4-AUTH-03)", () => {
        beforeEach(() => {
            memberRow = { role: "admin", status: "active" };
        });

        it("refuses to demote an active admin without a proof, and changes nothing", async () => {
            const res = await change({ role: "employee" });
            expect(res.status).toBe(403);
            expect(await res.json()).toMatchObject({ code: "step_up_required" });
            expect(roleUpdates()).toEqual([]);
            expect(grantWrites()).toEqual([]);
        });

        it("with a proof: spends it, writes the permission for this admin, demotes as the admin, then withdraws it", async () => {
            const res = await change({ role: "viewer", step_up_token: "tok" });
            expect(res.status).toBe(200);
            expect(proofSpends()).toHaveLength(1);
            expect(grantWrites()[0]?.payload).toEqual({ tenant_id: TENANT, user_id: MEMBER, granted_by: CALLER });
            expect(roleUpdates()[0]?.payload).toEqual({ role: "viewer" });
            expect(grantDeletes()).toHaveLength(1);
        });

        it("asks for nothing when the member is not an active admin, or stays admin", async () => {
            memberRow = { role: "admin", status: "suspended" };
            expect((await change({ role: "viewer" })).status).toBe(200);
            memberRow = { role: "employee", status: "active" };
            expect((await change({ role: "viewer" })).status).toBe(200);
            expect(proofSpends()).toEqual([]);
            expect(grantWrites()).toEqual([]);
        });
    });
});
