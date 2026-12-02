import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const OWNER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SHOP_A = "11111111-1111-4111-8111-111111111111";
const SHOP_B = "22222222-2222-4222-8222-222222222222";
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

let answer: (call: FakeCall) => FakeResult = () => ({});
const promotionsRpc = (name: string): FakeResult =>
    name === "team_recent_admin_promotions" ? { data: [{ tenant_id: SHOP_A, user_id: "u-promoted", promoted_at: daysAgo(3) }] } : {};
let fake = fakeServiceClient((call) => answer(call), { rpc: promotionsRpc });

vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: async (token: string) => (token === "good" ? { user: { id: OWNER }, error: null } : { user: null, error: "bad" }),
    createSupabaseServiceClient: () => fake.client,
}));

import { GET } from "./route";

const list = (token = "good") => GET(new Request("https://app.example/api/team/recent-admins", { headers: { Authorization: `Bearer ${token}` } }));

function filtersOf(call: FakeCall | undefined, method: string): unknown[][] {
    return (call?.filters ?? []).filter((f) => f.method === method).map((f) => f.args);
}

const profile = (name: string | null, email: string, role = "admin") => ({ display_name: name, email, role });

beforeEach(() => {
    answer = (call) => {
        if (call.table === "user_profiles") return { data: { is_active: true } };
        if (call.table === "tenant_members" && filtersOf(call, "eq").some(([column]) => column === "user_id")) {
            return { data: [{ tenant_id: SHOP_A }, { tenant_id: SHOP_B }] };
        }
        if (call.table === "tenant_members") {
            return {
                data: [
                    // Joined as admin a week ago.
                    { tenant_id: SHOP_A, user_id: "u-new", role: "admin", joined_at: daysAgo(7), invited_at: daysAgo(8), user_profiles: profile("سارة", "sara@shop.iq") },
                    // A member for a year, made admin 3 days ago.
                    { tenant_id: SHOP_A, user_id: "u-promoted", role: "admin", joined_at: daysAgo(365), invited_at: daysAgo(366), user_profiles: [profile(null, "omar@shop.iq")] },
                    // An admin for a year: not new.
                    { tenant_id: SHOP_B, user_id: "u-old", role: "admin", joined_at: daysAgo(365), invited_at: daysAgo(366), user_profiles: profile("علي", "ali@shop.iq") },
                    // An employee for a year, given system access 2 days ago: the side door (TI-R4-03).
                    { tenant_id: SHOP_B, user_id: "u-side", role: "employee", joined_at: daysAgo(300), invited_at: daysAgo(301), user_profiles: profile("نور", "noor@shop.iq", "employee") },
                    // An employee for a year, nothing new: not listed.
                    { tenant_id: SHOP_B, user_id: "u-quiet", role: "employee", joined_at: daysAgo(300), invited_at: daysAgo(301), user_profiles: profile("كرار", "karrar@shop.iq", "employee") },
                    // Platform staff: never listed.
                    { tenant_id: SHOP_B, user_id: "u-staff", role: "admin", joined_at: daysAgo(2), invited_at: daysAgo(2), user_profiles: profile("Staff", "staff@fermi.iq", "super_admin") },
                ],
            };
        }
        if (call.table === "user_permissions") return { data: [{ tenant_id: SHOP_B, user_id: "u-side", created_at: daysAgo(2) }, { tenant_id: SHOP_B, user_id: "u-side", created_at: daysAgo(5) }] };
        if (call.table === "tenants") return { data: [{ id: SHOP_A, business_name: "lm", identity_name: "متجر سارة" }, { id: SHOP_B, business_name: "Shop B" }] };
        return {};
    };
    fake = fakeServiceClient((call) => answer(call), { rpc: promotionsRpc });
});

describe("GET /api/team/recent-admins (after a forgot-password reset)", () => {
    it("lists the members who joined, were made admin or were given extra access in the owner's shops in the last 30 days, newest first", async () => {
        const res = await list();
        expect(res.status).toBe(200);
        const body = (await res.json()) as { data: { userId: string; shop: string; name: string | null; email: string | null; addedAt: string }[] };
        expect(body.data.map((admin) => admin.userId)).toEqual(["u-side", "u-promoted", "u-new"]);
        expect(body.data[0]).toMatchObject({ role: "employee", extraPermissions: 2, name: "نور" });
        expect(body.data[1]).toMatchObject({ tenantId: SHOP_A, shop: "متجر سارة", name: null, email: "omar@shop.iq", role: "admin", extraPermissions: 0 });
        expect(body.data[2]).toMatchObject({ name: "سارة", email: "sara@shop.iq" });
    });

    it("reads only the shops the caller is an active admin of, never the caller, and only the last 30 days of promotions", async () => {
        await list();
        const mine = fake.calls.find((c) => c.table === "tenant_members" && filtersOf(c, "eq").some(([column]) => column === "user_id"));
        expect(filtersOf(mine, "eq")).toEqual([
            ["user_id", OWNER],
            ["role", "admin"],
            ["status", "active"],
        ]);
        const others = fake.calls.find((c) => c.table === "tenant_members" && filtersOf(c, "in").length > 0);
        expect(filtersOf(others, "in")).toEqual([["tenant_id", [SHOP_A, SHOP_B]]]);
        expect(filtersOf(others, "eq")).toEqual([["status", "active"]]);
        expect(filtersOf(others, "neq")).toEqual([["user_id", OWNER]]);
        // Promotions come through the server-only function, never a direct read of the bell's table.
        expect(fake.calls.some((c) => c.table === "notifications")).toBe(false);
        expect(fake.rpcCalls.map((c) => c.name)).toEqual(["team_recent_admin_promotions"]);
        const args = fake.rpcCalls[0]?.args as { p_tenant_ids: string[]; p_since: string };
        expect(args.p_tenant_ids).toEqual([SHOP_A, SHOP_B]);
        const since = Date.parse(args.p_since);
        expect(Math.abs(Date.now() - 30 * DAY - since)).toBeLessThan(60_000);
    });

    it("lists nothing for someone who administers no shop, or whose profile is switched off", async () => {
        answer = (call) => (call.table === "user_profiles" ? { data: { is_active: false } } : { data: [{ tenant_id: SHOP_A }] });
        fake = fakeServiceClient((call) => answer(call), { rpc: promotionsRpc });
        expect(await (await list()).json()).toEqual({ success: true, data: [] });
        expect(fake.rpcCalls).toEqual([]);
    });

    it("needs a signed-in caller", async () => {
        expect((await list("bad")).status).toBe(401);
        expect(fake.calls).toEqual([]);
    });
});
