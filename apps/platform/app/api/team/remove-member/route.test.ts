import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const CALLER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MEMBER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TENANT = "11111111-1111-4111-8111-111111111111";
const SESSION_ID = "5b7c1d3e-9a2f-4c6b-8e1d-2f3a4b5c6d7e";
const PROOF_ID = "33333333-3333-4333-8333-333333333333";
const GRANT_ID = "44444444-4444-4444-8444-444444444444";

let verified: { user: { id: string } | null; error: string | null };
let proofHolds = true;
let memberRow: { role: string; status: string } | null = null;
let rpcAnswer: FakeResult = {};

let service = fakeServiceClient(() => ({}));
let asAdmin = fakeServiceClient(() => ({}));
const tokensUsed: string[] = [];

vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: async () => verified,
    createSupabaseServiceClient: () => service.client,
    createTypedSupabaseServiceClient: () => service.client,
    createSupabaseServerClientWithToken: (token: string) => {
        tokensUsed.push(token);
        return asAdmin.client;
    },
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));

import { POST } from "./route";

function bearer(passwordAt?: number) {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const amr = passwordAt === undefined ? [{ method: "otp", timestamp: 1 }] : [{ method: "password", timestamp: Math.floor(passwordAt / 1000) }];
    return `${part({ alg: "HS256" })}.${part({ sub: CALLER, session_id: SESSION_ID, amr })}.sig`;
}

function remove(body: Record<string, unknown>, token = bearer()) {
    return POST(
        new Request("https://app.example/api/team/remove-member", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
            body: JSON.stringify({ tenantId: TENANT, userId: MEMBER, ...body }),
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

beforeEach(() => {
    verified = { user: { id: CALLER }, error: null };
    proofHolds = true;
    memberRow = { role: "employee", status: "active" };
    rpcAnswer = {};
    tokensUsed.length = 0;
    service = fakeServiceClient(respondService);
    asAdmin = fakeServiceClient(() => ({}), { rpc: () => rpcAnswer });
});

describe("POST /api/team/remove-member", () => {
    it("removes an employee as the caller with no proof and no permission written", async () => {
        const res = await remove({});
        expect(res.status).toBe(200);
        expect(asAdmin.rpcCalls).toEqual([{ name: "remove_team_member", args: { p_tenant_id: TENANT, p_user_id: MEMBER } }]);
        expect(tokensUsed).toEqual([bearer()]);
        expect(proofSpends()).toEqual([]);
        expect(grantWrites()).toEqual([]);
    });

    it("refuses to remove an active admin without a proof, and removes nothing", async () => {
        memberRow = { role: "admin", status: "active" };
        const res = await remove({});
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: "step_up_required" });
        expect(asAdmin.rpcCalls).toEqual([]);
        expect(grantWrites()).toEqual([]);
    });

    it("with a proof: spends it, writes the permission for this admin, removes as the caller, then withdraws it", async () => {
        memberRow = { role: "admin", status: "active" };
        const res = await remove({ step_up_token: "tok" });
        expect(res.status).toBe(200);
        expect(proofSpends()).toHaveLength(1);
        expect(grantWrites()[0]?.payload).toEqual({ tenant_id: TENANT, user_id: MEMBER, granted_by: CALLER });
        expect(asAdmin.rpcCalls).toHaveLength(1);
        expect(grantDeletes()).toHaveLength(1);
        const order = service.calls.map((c) => `${c.table}:${c.op}`);
        expect(order.indexOf("auth_step_up_proofs:update")).toBeLessThan(order.indexOf("team_admin_grants:insert"));
    });

    it("lets a password sign-in of moments ago remove an admin without a proof", async () => {
        memberRow = { role: "admin", status: "active" };
        const res = await remove({}, bearer(Date.now() - 60_000));
        expect(res.status).toBe(200);
        expect(proofSpends()).toEqual([]);
        expect(grantWrites()).toHaveLength(1);
    });

    it("gives the proof back and withdraws the permission when the database refuses, and maps the refusal", async () => {
        memberRow = { role: "admin", status: "active" };
        rpcAnswer = { error: { message: "cannot remove the last admin", code: "42501" } };
        const res = await remove({ step_up_token: "tok" });
        expect(res.status).toBe(403);
        expect(grantDeletes()).toHaveLength(1);
        expect(proofReleases().map((c) => c.filters)).toEqual([[{ method: "eq", args: ["id", PROOF_ID] }]]);
        memberRow = { role: "employee", status: "active" };
        rpcAnswer = { error: { message: "member not found", code: "P0002" } };
        expect((await remove({})).status).toBe(404);
    });

    it("refuses a stranger, a bad body and removing oneself", async () => {
        verified = { user: null, error: "bad token" };
        expect((await remove({})).status).toBe(401);
        verified = { user: { id: CALLER }, error: null };
        expect((await remove({ userId: "not-a-uuid" })).status).toBe(400);
        expect((await remove({ userId: CALLER })).status).toBe(403);
        expect(asAdmin.rpcCalls).toEqual([]);
    });
});
