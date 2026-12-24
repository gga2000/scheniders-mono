import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const SHOP = "t-own";
const H = vi.hoisted(() => ({
    claims: null as null | { sub: string },
    tenantId: null as string | null,
    tokens: [] as string[],
    asked: [] as { name: string; eq: Record<string, unknown> }[],
    answers: {} as Record<string, { data: unknown; error: { message: string } | null }>,
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn(), flush: vi.fn(async () => true) }));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClientWithToken: (token: string) => {
        H.tokens.push(token);
        const query = (name: string, eq: Record<string, unknown>) => {
            if (name !== "user_profiles") H.asked.push({ name, eq });
            const answer = () =>
                Promise.resolve(name === "user_profiles" ? { data: { current_tenant_id: H.tenantId }, error: null } : (H.answers[name] ?? { data: [], error: null }));
            const chain: Record<string, unknown> = {};
            for (const op of ["select", "order", "limit", "is"]) chain[op] = () => chain;
            chain.eq = (column: string, value: unknown) => {
                eq[column] = value;
                return chain;
            };
            chain.maybeSingle = answer;
            chain.then = (ok: (a: unknown) => unknown, fail: (e: unknown) => unknown) => answer().then(ok, fail);
            return chain;
        };
        return {
            auth: { getClaims: async () => ({ data: H.claims ? { claims: H.claims } : null, error: null }) },
            from: (table: string) => query(table, {}),
            rpc: (name: string, args: Record<string, unknown>) => query(name, { ...args }),
        };
    },
}));

import { GET } from "./route";

const get = (query: string, headers: Record<string, string> = { Authorization: "Bearer user-token" }) =>
    GET(new NextRequest(`https://app.example/api/reads?${query}`, { headers }));

beforeEach(() => {
    H.claims = { sub: "u-1" };
    H.tenantId = SHOP;
    H.tokens.length = 0;
    H.asked.length = 0;
    H.answers = {};
});

describe("GET /api/reads", () => {
    it("runs each read as the caller, on the shop their profile has open", async () => {
        H.answers = { orders: { data: [{ id: "o1" }], error: null } };
        const res = await get("names=hasOrders,blacklist&tenantId=t-other");
        expect(res.headers.get("cache-control")).toBe("private, no-store");
        expect(await res.json()).toEqual({ tenantId: SHOP, answers: { hasOrders: { ok: true, data: true }, blacklist: { ok: true, data: [] } } });
        expect(H.tokens).toEqual(["user-token"]);
        expect(H.asked.map((a) => a.eq.tenant_id)).toEqual([SHOP, SHOP]);
    });

    it("marks a failed read and still answers the others", async () => {
        H.answers = { blacklist: { data: null, error: { message: "timeout" } } };
        const body = await (await get("names=hasOrders,blacklist")).json();
        expect(body.answers).toEqual({ hasOrders: { ok: true, data: false }, blacklist: { ok: false, error: "timeout" } });
    });

    it("refuses a caller with no valid sign-in and reads nothing", async () => {
        expect((await get("names=hasOrders", {})).status).toBe(401);
        H.claims = null;
        expect((await get("names=hasOrders")).status).toBe(401);
        expect(H.asked).toHaveLength(0);
    });

    it("refuses a name that is not one of the reads", async () => {
        for (const names of ["", "nope", "hasOrders,constructor"]) expect((await get(`names=${names}`)).status).toBe(400);
        expect(H.tokens).toHaveLength(0);
    });
});
