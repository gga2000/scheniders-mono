/// <reference types="vitest/globals" />

// The looks page's four calls: what each reads, what it writes, and who it
// turns away. How a look is put on is tested in lib/look-switch.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import type { StoreConfigV2 } from "@scheniders/shared";
import type { RequestCaller } from "@/lib/auth/require-request-caller";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";

type Row = Record<string, unknown>;
type Refusal = { code?: string; message: string };

const world = vi.hoisted(() => ({
    caller: null as RequestCaller | null,
    asked: [] as Array<{ requirement: string; options: unknown }>,
    allowed: true,
    /** What each table answers. */
    tables: {} as Record<string, Row[]>,
    saved: [] as Row[],
    rpcs: [] as Array<{ token: string; name: string; args: Row }>,
    /** What change_store_look answers, in turn; then success. */
    refusals: [] as Refusal[],
    onRefusal: null as (() => void) | null,
}));

vi.mock("@/lib/job-monitor", () => ({ withFailureReport: (_job: string, handler: unknown) => handler }));
vi.mock("@/lib/auth/require-request-caller", () => ({
    requireRequestCaller: async (_req: Request, requirement: string, options?: unknown) => {
        world.asked.push({ requirement, options });
        return world.caller;
    },
}));
vi.mock("@/lib/plan-gate", async (original) => ({
    ...(await original<typeof import("@/lib/plan-gate")>()),
    shopHasFeature: async () => ({ ok: true, allowed: world.allowed }),
}));
vi.mock("@/lib/supabase-server", () => {
    /** Rows of one table; every filter on the shop's id must be the session's. */
    const query = (table: string) => {
        const answer = () => ({ data: world.tables[table] ?? [], error: null });
        const q: Record<string, unknown> = {
            upsert: async (row: Row) => {
                world.saved.push({ table, ...row });
                return { error: null };
            },
            maybeSingle: async () => ({ data: (world.tables[table] ?? [])[0] ?? null, error: null }),
            then: (resolve: (value: unknown) => void) => resolve(answer()),
        };
        for (const chain of ["select", "in", "not", "order", "limit"]) q[chain] = () => q;
        q.eq = (column: string, value: unknown) => {
            if (column === "tenant_id" || (table === "tenants" && column === "id")) expect(value).toBe(TENANT);
            return q;
        };
        return q;
    };
    return {
        createTypedSupabaseServiceClient: () => ({ from: query }),
        createSupabaseServerClientWithToken: (token: string) => ({
            rpc: async (name: string, args: Row) => {
                world.rpcs.push({ token, name, args });
                const refusal = world.refusals.shift() ?? null;
                if (refusal) world.onRefusal?.();
                return { data: refusal ? null : 8, error: refusal };
            },
        }),
    };
});

import { GET } from "./route";
import { POST as tryLook } from "./try/route";
import { POST as changeLook } from "./change/route";
import { POST as goBack } from "./back/route";

const TENANT = "11111111-1111-4111-8111-111111111111";
const admin: RequestCaller = { ok: true, userId: "22222222-2222-4222-8222-222222222222", tenantId: TENANT, role: "admin", platformAdmin: false, readOnly: false };
const TITLE = "مكابات، كل شي لطفلك";

function shopSaying(title: string): StoreConfigV2 {
    const cfg = buildStarterStoreConfigV2({ templateId: "scheniders_original", packId: "kids", businessName: "مكابات" });
    const opening = cfg.pages.find((p) => p.page_id === "home")?.sections.find((s) => s.type === "hero_card_float");
    if (!opening) throw new Error("no opening");
    opening.base.headline_i18n = { ar: title };
    return cfg;
}
const post = (body?: unknown) =>
    new NextRequest("https://app.usefermi.com/api/store-looks", {
        method: "POST",
        headers: { Authorization: "Bearer merchant-token" },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
const lookIn = (config: unknown) => (config as StoreConfigV2 | null)?.template?.direction_id ?? null;

beforeEach(() => {
    vi.stubEnv("PREVIEW_TOKEN_SECRET", "test-secret");
    world.caller = admin;
    world.asked = [];
    world.allowed = true;
    world.saved = [];
    world.rpcs = [];
    world.refusals = [];
    world.onRefusal = null;
    world.tables = {
        tenants: [{ slug: "mkabat", business_types: ["toys"], store_config_v2: shopSaying(TITLE), store_config_v2_draft: null, store_config_sync_rev: 7 }],
        industries: [
            { id: "a", name: "Fashion & apparel", name_ar: null, recommended_template_id: "boutique" },
            { id: "b", name: "Toys & kids", name_ar: null, recommended_template_id: "kids" },
        ],
        products: [{ id: "p1", slug: "teddy" }],
    };
});
afterEach(() => vi.unstubAllEnvs());

describe("opening the page", () => {
    it("says which look the shop has, what it sells, and the look every plan opens", async () => {
        const res = await GET(new NextRequest("https://app.usefermi.com/api/store-looks"));
        expect(await res.json()).toEqual({
            success: true,
            data: {
                status: { open: true, look: "scheniders_original", waiting: null, back: null, unpublished: false },
                trades: ["toys"],
                free_look: "kids",
                ordering: "product",
                product_path: "/products/teddy",
                colors: ["#f7db17", "#3e3129", "#fbb82e"],
            },
        });
    });

    it("reads an older shop's trade from the words it opened with", async () => {
        world.tables.tenants[0].business_types = [];
        expect((await (await GET(new NextRequest("https://app.usefermi.com/api/store-looks"))).json()).data.trades).toEqual(["toys"]);
    });
});

describe("your own shop in a look", () => {
    it("is dressed beside the shop, never in it, and opens with a link of its own", async () => {
        const res = await tryLook(post({ look: "t2_livery" }));
        const { data } = await res.json();
        expect(world.rpcs).toEqual([]);
        expect(world.saved).toHaveLength(1);
        expect(world.saved[0]).toMatchObject({ table: "store_looks", tenant_id: TENANT, tried_look: "t2_livery" });
        expect(JSON.stringify(world.saved[0].tried_config)).toContain(TITLE);
        const link = new URL(data.url);
        expect(link.pathname).toBe("/api/draft-view");
        expect(link.searchParams.get("tenant")).toBe("try-mkabat");
        expect(link.searchParams.get("token")).toBeTruthy();
        expect(data).toMatchObject({ own: { words: 1, photos: 0 }, ordering: "cart" });
    });

    it("is open on every plan, and refuses a look that does not exist", async () => {
        world.allowed = false;
        expect((await tryLook(post({ look: "t2_livery" }))).status).toBe(200);
        expect((await tryLook(post({ look: "no_such_look" }))).status).toBe(404);
        expect((await tryLook(post({ look: 5 }))).status).toBe(400);
    });
});

describe("choosing a look", () => {
    it("writes it as the merchant, from the copies it read, and answers how the shop stands", async () => {
        const res = await changeLook(post({ look: "t2_livery", how: "live" }));
        const { data } = await res.json();
        expect(data.status).toEqual({ open: true, look: "t2_livery", waiting: null, back: { look: "scheniders_original" }, unpublished: false });
        // The shop as customers now see it: the store drops its old copy first.
        const link = new URL(data.store_url);
        expect([link.pathname, link.searchParams.get("tenant")]).toEqual(["/api/store-fresh", "mkabat"]);
        expect(link.searchParams.get("token")).toBeTruthy();
        expect(world.rpcs).toHaveLength(1);
        const { token, name, args } = world.rpcs[0];
        expect({ token, name }).toEqual({ token: "merchant-token", name: "change_store_look" });
        expect(args).toMatchObject({ p_tenant_id: TENANT, p_draft: null, p_expected_sync_rev: 7, p_keep_earlier: false });
        expect(args.p_old_label).toMatch(/^شكل .+ قبل التغيير$/);
        expect(lookIn(args.p_live)).toBe("t2_livery");
        expect(JSON.stringify(args.p_live)).toContain(TITLE);
    });

    it("to edit first leaves the live store alone", async () => {
        const res = await changeLook(post({ look: "t2_livery", how: "draft" }));
        expect((await res.json()).data).toMatchObject({ status: { look: "scheniders_original", waiting: "t2_livery" }, store_url: null });
        expect(world.rpcs[0].args.p_live).toBeNull();
        expect(lookIn(world.rpcs[0].args.p_draft)).toBe("t2_livery");
    });

    it("on the Start plan opens the look made for the trade alone", async () => {
        world.allowed = false;
        const refused = await changeLook(post({ look: "t2_livery", how: "live" }));
        expect(refused.status).toBe(403);
        expect(await refused.json()).toEqual({ success: false, error: "plan_feature_locked", feature: "store.looks" });
        expect(world.rpcs).toEqual([]);
        expect((await changeLook(post({ look: "kids", how: "live" }))).status).toBe(200);
    });

    it("is made again from what the shop is now, when it moved meanwhile", async () => {
        world.refusals = [{ code: "PT409", message: "draft_changed" }];
        world.onRefusal = () => {
            world.tables.tenants[0] = { ...world.tables.tenants[0], store_config_v2: shopSaying("اسم جديد"), store_config_sync_rev: 9 };
        };
        expect((await changeLook(post({ look: "t2_livery", how: "live" }))).status).toBe(200);
        expect(world.rpcs.map((r) => r.args.p_expected_sync_rev)).toEqual([7, 9]);
        expect(JSON.stringify(world.rpcs[1].args.p_live)).toContain("اسم جديد");
    });

    it("gives up politely when the shop never stands still, and says when nothing would change", async () => {
        world.refusals = Array.from({ length: 5 }, () => ({ code: "PT409", message: "draft_changed" }));
        const busy = await changeLook(post({ look: "t2_livery", how: "live" }));
        expect([busy.status, (await busy.json()).error]).toEqual([409, "draft_changed"]);
        const same = await changeLook(post({ look: "scheniders_original", how: "live" }));
        expect([same.status, (await same.json()).error]).toEqual([409, "nothing_to_change"]);
    });

    it("names the paid tool a draft would start", async () => {
        world.refusals = [{ code: "P0001", message: "plan_locked_store.growth" }];
        const res = await changeLook(post({ look: "t2_livery", how: "live" }));
        expect([res.status, await res.json()]).toEqual([403, { success: false, error: "plan_feature_locked", feature: "store.growth" }]);
    });
});

describe("going back", () => {
    it("puts the kept look on again, on every plan", async () => {
        world.allowed = false;
        const old = shopSaying(TITLE);
        world.tables.store_looks = [{ previous_live: old, previous_draft: null, changed_at: "2026-12-25T08:00:00Z" }];
        world.tables.tenants[0].store_config_v2 = buildStarterStoreConfigV2({ templateId: "t2_livery", packId: "kids", businessName: "مكابات" });
        const res = await goBack(post());
        expect((await res.json()).data.status).toMatchObject({ look: "scheniders_original", back: { look: "t2_livery" } });
        expect(world.rpcs[0].args.p_live).toEqual(old);
    });

    it("has nowhere to go before the first change", async () => {
        const res = await goBack(post());
        expect([res.status, (await res.json()).error]).toEqual([409, "nothing_to_change"]);
    });
});

describe("who may", () => {
    it.each([
        ["try", tryLook],
        ["change", changeLook],
        ["back", goBack],
    ])("%s: an admin of an unlocked shop, asked before anything is read", async (_, handler) => {
        world.caller = { ok: false, response: NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 }) };
        expect((await handler(post({ look: "t2_livery", how: "live" }))).status).toBe(401);
        expect(world.asked).toEqual([{ requirement: "tenant-admin", options: { refuseWhileLocked: true } }]);
        expect(world.saved).toEqual([]);
        expect(world.rpcs).toEqual([]);
    });
});
