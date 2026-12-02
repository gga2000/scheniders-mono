import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const TENANT = "11111111-1111-4111-8111-111111111111";

function respond(call: FakeCall): FakeResult {
    if (call.table === "admin_users" && call.op === "select") return { data: staffRow };
    if (call.table === "access_requests" && call.op === "select") {
        return { data: { id: "req-1", user_id: "user-1", email: "hire@example.com", name: "Hire", status: "pending" } };
    }
    return {};
}

let staffRow: { admin_role: string; is_active: boolean } | null = { admin_role: "super_admin", is_active: true };
let fake = fakeServiceClient(respond);

vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: async () => ({ user: { id: "super-1" }, error: null }),
    createSupabaseServiceClient: () => fake.client,
}));

import { POST } from "./route";

/** A bearer token for super-1's session, signed in with the password at `passwordAt` (ms), or by a link when absent. */
function bearer(passwordAt?: number) {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const amr = passwordAt === undefined ? [{ method: "otp", timestamp: 1 }] : [{ method: "password", timestamp: Math.floor(passwordAt / 1000) }];
    return `${part({ alg: "HS256" })}.${part({ sub: "super-1", session_id: "5b7c1d3e-9a2f-4c6b-8e1d-2f3a4b5c6d7e", amr })}.sig`;
}

function approve(role: string | undefined, token = bearer(Date.now() - 60_000)) {
    return new Request("http://localhost/api/admin/access-requests", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ requestId: "req-1", tenantId: TENANT, ...(role ? { role } : {}) }),
    });
}

beforeEach(() => {
    staffRow = { admin_role: "super_admin", is_active: true };
    fake = fakeServiceClient(respond);
});

describe("POST /api/admin/access-requests — who may approve (R4-ST-02/03)", () => {
    it("reads the platform administrator from the staff list, not the profile", async () => {
        staffRow = null;
        expect((await POST(approve("employee"))).status).toBe(403);
        staffRow = { admin_role: "support_staff", is_active: true };
        expect((await POST(approve("employee"))).status).toBe(403);
        staffRow = { admin_role: "super_admin", is_active: false };
        expect((await POST(approve("employee"))).status).toBe(403);
        expect(fake.calls.some((c) => c.table === "tenant_members")).toBe(false);
    });

    it("asks for the super admin's proof first: no proof, nothing provisioned", async () => {
        const res = await POST(approve("admin", bearer()));
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: "step_up_required" });
        expect(fake.calls.some((c) => c.table === "tenant_members" || c.table === "user_profiles" && c.op === "upsert")).toBe(false);
    });
});

describe("POST /api/admin/access-requests — membership role", () => {
    it.each([
        ["employee", "employee", "employee"],
        ["viewer", "viewer", "viewer"],
        ["admin", "admin", "admin"],
        [undefined, "employee", "employee"],
    ])("approving as %s → profile %s, tenant_members %s", async (role, profileRole, memberRole) => {
        const res = await POST(approve(role));
        expect(res.status).toBe(200);
        const member = fake.calls.find((c) => c.table === "tenant_members" && c.op === "upsert")?.payload;
        const profile = fake.calls.find((c) => c.table === "user_profiles" && c.op === "upsert")?.payload;
        expect(member).toMatchObject({ tenant_id: TENANT, user_id: "user-1", role: memberRole });
        expect(profile).toMatchObject({ role: profileRole });
    });
});

describe("POST /api/admin/access-requests — team seats (Fermi A2)", () => {
    it("a store with no free seat answers 402 and leaves the request pending", async () => {
        fake = fakeServiceClient((call) =>
            call.table === "tenant_members" && call.op === "upsert"
                ? { error: { message: "team is full", code: "PT402", hint: "TEAM_LIMIT" } }
                : respond(call),
        );
        const res = await POST(approve("employee"));
        expect(res.status).toBe(402);
        expect(await res.json()).toMatchObject({ code: "team_limit" });
        expect(fake.calls.some((c) => c.table === "access_requests" && c.op === "update")).toBe(false);
    });
});
