import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: vi.fn(),
}));
// The cron guard now fails CLOSED, so these tests present the real calling
// convention — a configured secret plus a matching Bearer header — instead of
// relying on the check disabling itself when no secret was set.
vi.mock("@/lib/env", () => ({ env: { CRON_SECRET: "test-cron-secret" } }));
vi.mock("@/lib/abandoned-cart-sender", () => ({
    CART_RECOVERY_TEMPLATE: "abandoned_cart_recovery",
    sendCartRecoveryMessage: vi.fn(),
}));
// Every test store may send on the shared number except "t-blocked".
vi.mock("@/lib/interakt", () => ({ sharedSenderAllows: (id: string) => id !== "t-blocked" }));
const limiter = vi.hoisted(() => ({ consumeRateLimit: vi.fn() }));
vi.mock("@/lib/rate-limit", () => limiter);
const clock = vi.hoisted(() => ({ outOfTime: (): boolean => false, reportDeferredStores: vi.fn() }));
vi.mock("@/lib/cron-budget", () => ({ storeBudget: () => () => clock.outOfTime(), reportDeferredStores: clock.reportDeferredStores }));
const hours = vi.hoisted(() => ({ open: true }));
vi.mock("@/lib/follow-up-window", async (original) => ({
    ...(await original<typeof import("@/lib/follow-up-window")>()),
    isInsideWindow: () => hours.open,
}));

import { hasFeature, type PlanFeature, type PlanSubject } from "@scheniders/shared/plan-features";
import { GET } from "./route";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { sendCartRecoveryMessage } from "@/lib/abandoned-cart-sender";

/** A request carrying the cron secret, as Vercel Cron sends it. */
function authedRequest() {
    return new Request("http://x/api/cron/abandoned-cart-recovery", {
        headers: { authorization: "Bearer test-cron-secret" },
    });
}

type Cart = Record<string, unknown>;

/** The carts query APPLIES its `is` / `not is` filters, so a cart is only
 *  kept out of the sweep if the route actually asked for that. */
function makeClient(
    carts: Cart[],
    tenants: unknown[],
    sweptCheckouts: Array<{ tenant_id: string; outcome: string; removed: number }> = [],
    more: { orders?: Cart[]; failed?: Cart[]; /** A store whose carts read fails. */ brokenStore?: string; /** The saved bot settings, and whether the plan has the bot. */ bot?: { enabled: boolean }; botPlan?: boolean } = {},
) {
    // tenants_with_feature answers as the database would with the starting
    // plans; every other call is the cart sweep.
    const rpc = vi.fn((fn: string, args?: { p_tenant_ids?: string[]; p_key?: string }) => {
        if (fn === "tenants_with_feature") {
            const open = (tenants as Array<PlanSubject & { id: string }>)
                .filter((t) => args?.p_tenant_ids?.includes(t.id) && hasFeature(t, args.p_key as PlanFeature))
                .map((t) => t.id);
            return Promise.resolve({ data: open, error: null });
        }
        if (fn === "tenant_has_feature") return Promise.resolve({ data: more.botPlan ?? true, error: null });
        return Promise.resolve({ data: sweptCheckouts, error: null });
    });
    // update().eq() is the claim release; update().eq().is().select() the claim,
    // which lands only while the cart is still unclaimed.
    const claimed = new Set<string>();
    const updateEq = vi.fn((_col: string, id: string) => {
        return Object.assign(Promise.resolve({ error: null }), {
            is: () => ({
                select: () => {
                    if (claimed.has(id)) return Promise.resolve({ data: [], error: null });
                    claimed.add(id);
                    return Promise.resolve({ data: [{ id }], error: null });
                },
            }),
        });
    });
    const predicates: Array<(r: Cart) => boolean> = [];
    const cartsChain: Record<string, unknown> = {};
    cartsChain.is = (col: string, value: unknown) => {
        predicates.push((r) => (r[col] ?? null) === value);
        return cartsChain;
    };
    cartsChain.not = (col: string, operator: string, value: unknown) => {
        if (operator !== "is") throw new Error(`unsupported not.${operator}`);
        predicates.push((r) => (r[col] ?? null) !== value);
        return cartsChain;
    };
    let broken = false;
    cartsChain.eq = (col: string, value: unknown) => {
        broken = col === "tenant_id" && value === more.brokenStore;
        predicates.push((r) => r[col] === value);
        return cartsChain;
    };
    cartsChain.in = (col: string, values: unknown[]) => {
        predicates.push((r) => values.includes(r[col]));
        return cartsChain;
    };
    cartsChain.lte = () => cartsChain;
    cartsChain.gte = (col: string, value: string) => {
        predicates.push((r) => String(r[col]) >= value);
        return cartsChain;
    };
    cartsChain.order = () => cartsChain;
    cartsChain.limit = (n: number) => {
        const rows = carts.filter((c) => predicates.every((p) => p(c))).slice(0, n);
        predicates.length = 0;
        if (broken) return Promise.resolve({ data: null, error: { message: "timeout" } });
        return Promise.resolve({ data: rows, error: null });
    };
    // The route asks for opted-in stores only: apply that filter like the database would.
    const tenantsChain = {
        eq: (path: string, value: string) => {
            if (path !== "store_config_v2->commerce->cart_recovery->>enabled") throw new Error(`unexpected filter ${path}`);
            const enabled = (tenants as Array<{ store_config_v2?: { commerce?: { cart_recovery?: { enabled?: unknown } } } }>)
                .filter((t) => String(t.store_config_v2?.commerce?.cart_recovery?.enabled) === value);
            return Promise.resolve({ data: enabled, error: null });
        },
    };
    // Every send is logged, so its delivery receipt can charge the shop.
    const logged: Array<Record<string, unknown>> = [];
    const answer = (rows: Cart[]) => {
        const chain: Record<string, unknown> = {
            maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
            then: (done: (r: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(done),
        };
        for (const op of ["eq", "in", "gte"]) chain[op] = () => chain;
        return { select: () => chain };
    };
    const logs = { ...answer(more.failed ?? []), insert: vi.fn(async (row: Record<string, unknown>) => { logged.push(row); return { error: null }; }) };
    const client = {
        rpc,
        from: (table: string) =>
            table === "tenants"
                ? { select: () => tenantsChain }
                : table === "app_settings" || table === "orders"
                  ? answer(table === "orders" ? more.orders ?? [] : more.bot ? [{ value: more.bot }] : [])
                  : table === "whatsapp_logs"
                  ? logs
                  : { select: () => cartsChain, update: () => ({ eq: updateEq }) },
    };
    return { client, updateEq, rpc, claimed, logged };
}

// Past any delay (24 h at most) and inside the 48 h window the sweep still nudges.
const OLD = new Date(Date.now() - 25 * 60 * 60_000).toISOString();
const CONSENTED = "2020-01-01T00:00:00Z";

function cart(overrides: Cart = {}): Cart {
    return {
        id: "c1",
        tenant_id: "t1",
        phone: "07700000000",
        items: [],
        subtotal_iqd: 1000,
        updated_at: OLD,
        consent_at: CONSENTED,
        ...overrides,
    };
}

const optedIn = {
    id: "t1",
    // Cart recovery is a Team tool (plan switch carts.recovery).
    plan: "growth",
    status: "active",
    is_demo: false,
    store_config_v2: { commerce: { cart_recovery: { enabled: true, delay_minutes: 30 } } },
};

beforeEach(() => {
    vi.clearAllMocks();
    hours.open = true;
    limiter.consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 39, retryAfterSeconds: 0 });
});

describe("GET /api/cron/abandoned-cart-recovery", () => {
    it("nudges + marks reminded for a consented cart of an opted-in tenant past its delay", async () => {
        const { client, updateEq, logged } = makeClient([cart()], [optedIn]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({
            success: true,
            messageId: "wa-1",
        });

        const res = await GET(authedRequest());
        const json = await res.json();
        expect(json.sent).toBe(1);
        expect(json.skipped).toBe(0);
        expect(sendCartRecoveryMessage).toHaveBeenCalledTimes(1);
        expect(updateEq).toHaveBeenCalledTimes(1);
        // Logged for the shop, so Interakt's receipt charges it (or a trial counts it).
        expect(logged).toEqual([expect.objectContaining({
            tenant_id: "t1", template_name: "abandoned_cart_recovery", direction: "outbound", status: "sent", interakt_message_id: "wa-1",
        })]);
    });

    it.each([
        ["sends nothing once the shop turned its bot off", { bot: { enabled: false } }, 0],
        ["sends with the bot on", { bot: { enabled: true } }, 1],
        ["sends for a plan without the bot, which cannot turn it on", { bot: { enabled: false }, botPlan: false }, 1],
    ])("%s", async (_name, more, sent) => {
        const { client } = makeClient([cart()], [optedIn], [], more);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true, messageId: "wa-1" });
        expect((await (await GET(authedRequest())).json()).sent).toBe(sent);
    });

    it("claims a cart before sending, so a cart another run already claimed is never sent twice", async () => {
        const { client, claimed } = makeClient([cart()], [optedIn]);
        claimed.add("c1");
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });

        const json = await (await GET(authedRequest())).json();
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
        expect(json.sent).toBe(0);
    });

    it("releases the claim when Interakt refused the send, keeps it when delivery is unknown", async () => {
        for (const [delivery, releases] of [["not_sent", true], ["unknown", false]] as const) {
            vi.clearAllMocks();
            limiter.consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 39, retryAfterSeconds: 0 });
            const { client, updateEq } = makeClient([cart()], [optedIn]);
            (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
            (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: false, error: "x", delivery });

            const res = await GET(authedRequest());
            // Every attempted send failed: the run is a failure the monitor must see.
            expect(res.status).toBe(500);
            // One call is the claim; a release is a second update on the same cart.
            expect(updateEq).toHaveBeenCalledTimes(releases ? 2 : 1);
        }
    });

    it("waits for the store's sending hours", async () => {
        hours.open = false;
        const { client } = makeClient([cart()], [optedIn]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        expect(await (await GET(authedRequest())).json()).toMatchObject({ success: true, processed: 0, sent: 0 });
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
    });

    it.each([
        ["still waiting", { status: "pending_checkout", deleted_at: null }, 1],
        ["taken up by staff", { status: "contacted", deleted_at: null }, 0],
        ["in the trash", { status: "pending_checkout", deleted_at: "2026-12-20T00:00:00Z" }, 0],
    ])("a cart whose checkout order is %s", async (_name, order, sends) => {
        const { client } = makeClient([cart({ order_id: "o1" })], [optedIn], [], { orders: [{ id: "o1", ...order }] });
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });
        await GET(authedRequest());
        expect(sendCartRecoveryMessage).toHaveBeenCalledTimes(sends);
    });

    it("gives a cart up after three refusals, and moves on to the next", async () => {
        const refused = Array.from({ length: 3 }, () => ({ cart_id: "c1" }));
        const { client } = makeClient([cart(), cart({ id: "c2" })], [optedIn], [], { failed: refused });
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });
        await GET(authedRequest());
        expect(vi.mocked(sendCartRecoveryMessage).mock.calls.map(([c]) => c.id)).toEqual(["c2"]);
        expect(limiter.consumeRateLimit).toHaveBeenCalledTimes(1);
    });

    it("stops a store's paid sends at the daily cap, and when the limiter is down", async () => {
        for (const verdict of [
            { allowed: false, remaining: 0, retryAfterSeconds: 60 },
            { allowed: false, remaining: 0, retryAfterSeconds: 0, error: "down" },
        ]) {
            const { client, updateEq } = makeClient([cart()], [optedIn]);
            (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
            limiter.consumeRateLimit.mockResolvedValueOnce(verdict);
            const json = await (await GET(authedRequest())).json();
            expect(json.sent).toBe(0);
            expect(json.skipped).toBe(1);
            expect(updateEq).not.toHaveBeenCalled();
        }
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
        expect(limiter.consumeRateLimit).toHaveBeenCalledWith("cart-recovery:t1", 40, 86_400);
    });

    it("never messages a capture without consent, even for an opted-in tenant", async () => {
        const { client, updateEq } = makeClient([cart({ consent_at: null })], [optedIn]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);

        const res = await GET(authedRequest());
        const json = await res.json();
        expect(json.sent).toBe(0);
        expect(json.processed).toBe(0);
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
        expect(updateEq).not.toHaveBeenCalled();
    });

    it("skips carts of a tenant that hasn't opted in", async () => {
        const { client } = makeClient(
            [cart()],
            [{ id: "t1", store_config_v2: { commerce: { cart_recovery: { enabled: false } } } }],
        );
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);

        const res = await GET(authedRequest());
        const json = await res.json();
        expect(json.sent).toBe(0);
        expect(json.processed).toBe(0);
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
    });

    it("sends nothing for an opted-in store on Start: recovery is a Team tool", async () => {
        const { client } = makeClient([cart()], [{ ...optedIn, plan: "starter" }]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);

        const json = await (await GET(authedRequest())).json();
        expect(json.processed).toBe(0);
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
    });

    it("a store in its trial on Start counts as Team and is nudged", async () => {
        const { client } = makeClient([cart()], [{ ...optedIn, plan: "starter", status: "trial" }]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true, messageId: "wa-1" });

        const json = await (await GET(authedRequest())).json();
        expect(json.sent).toBe(1);
    });

    it("sends nothing for a store with no cart_recovery key at all (scheniders-iraq today)", async () => {
        const { client } = makeClient(
            [cart()],
            [{ id: "t1", store_config_v2: { commerce: { shipping: {} } } }],
        );
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);

        const res = await GET(authedRequest());
        const json = await res.json();
        expect(json.sent).toBe(0);
        expect(json.processed).toBe(0);
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
    });

    it("an opted-out store's backlog no longer starves an opted-in store", async () => {
        const backlog = Array.from({ length: 60 }, (_, i) => cart({ id: `off-${i}`, tenant_id: "t-off" }));
        const { client } = makeClient(
            [...backlog, cart({ id: "on-1" })],
            [optedIn, { id: "t-off", store_config_v2: { commerce: { cart_recovery: { enabled: false } } } }],
        );
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });

        const json = await (await GET(authedRequest())).json();
        expect(json).toMatchObject({ processed: 1, sent: 1 });
    });

    it("one store's flood of captures or spent budget never starves another store", async () => {
        const flood = Array.from({ length: 80 }, (_, i) => cart({ id: `a-${i}`, tenant_id: "t-a" }));
        const storeA = { ...optedIn, id: "t-a" };
        const { client } = makeClient([...flood, cart({ id: "b-1" })], [storeA, optedIn]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });
        // Store A's daily budget is already spent.
        limiter.consumeRateLimit.mockImplementation(async (key: string) =>
            key === "cart-recovery:t-a"
                ? { allowed: false, remaining: 0, retryAfterSeconds: 60 }
                : { allowed: true, remaining: 39, retryAfterSeconds: 0 },
        );

        const json = await (await GET(authedRequest())).json();
        expect(json.sent).toBe(1);
        expect(sendCartRecoveryMessage).toHaveBeenCalledWith(expect.objectContaining({ id: "b-1" }));
        // A stops at its first refused cart instead of burning the batch.
        expect(limiter.consumeRateLimit.mock.calls.filter((c) => c[0] === "cart-recovery:t-a")).toHaveLength(1);
    });

    it("one store's failed read does not stop the others, and the run still answers 500", async () => {
        const { client } = makeClient([cart({ id: "b-1" })], [{ ...optedIn, id: "t-a" }, optedIn], [], { brokenStore: "t-a" });
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });
        // Whatever the shuffle, the broken store comes first in one of these.
        vi.spyOn(Math, "random").mockReturnValue(0.99);
        const res = await GET(authedRequest());
        expect(res.status).toBe(500);
        expect(await res.json()).toMatchObject({ sent: 1, storeErrors: ["t-a: timeout"] });
        vi.mocked(Math.random).mockRestore();
    });

    it("claims no cart once its time is up, and reports the stores left for the next run", async () => {
        let checks = 0;
        clock.outOfTime = () => ++checks > 2; // the first store, its first cart, then time is up
        const { client, claimed } = makeClient(
            [cart({ id: "a-1", tenant_id: "t-a" }), cart({ id: "a-2", tenant_id: "t-a" }), cart({ id: "b-1" })],
            [{ ...optedIn, id: "t-a" }, optedIn],
        );
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockResolvedValue({ success: true });
        const json = await (await GET(authedRequest())).json();
        clock.outOfTime = () => false;
        expect(json.sent).toBe(1);
        expect(claimed.size).toBe(1);
        expect(clock.reportDeferredStores).toHaveBeenCalledWith("abandoned-cart-recovery", 1, 2);
    });

    it("a database error while preparing the message gives the cart back to the next run", async () => {
        const { client, updateEq } = makeClient([cart()], [optedIn]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);
        (sendCartRecoveryMessage as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("wallet read failed"));
        expect((await GET(authedRequest())).status).toBe(500);
        expect(updateEq).toHaveBeenCalledTimes(2); // the claim, then its release
    });

    it("never reads carts of a store not allowed on the shared number", async () => {
        const blocked = { ...optedIn, id: "t-blocked" };
        const { client } = makeClient([cart({ tenant_id: "t-blocked" })], [blocked]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);

        const json = await (await GET(authedRequest())).json();
        expect(json.processed).toBe(0);
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
    });

    it("never nudges a cart idle for more than two days", async () => {
        const { client } = makeClient([cart({ updated_at: "2020-01-01T00:00:00Z" })], [optedIn]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);

        const json = await (await GET(authedRequest())).json();
        expect(json.processed).toBe(0);
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
    });

    it("moves junk and 14-day-old abandoned checkouts to the trash and reports them by reason", async () => {
        const { client, rpc } = makeClient([], [], [
            { tenant_id: "t1", outcome: "expired", removed: 3 },
            { tenant_id: "t2", outcome: "expired", removed: 2 },
            { tenant_id: "t1", outcome: "junk_location", removed: 1 },
        ]);
        (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(client);

        const res = await GET(authedRequest());
        const json = await res.json();
        expect(rpc).toHaveBeenCalledWith("sweep_abandoned_carts", { _expire_after: "14 days" });
        expect(json.checkoutsRemoved).toEqual({ expired: 5, junk_location: 1 });
    });

    it("THE RISK: refuses an unauthenticated caller", async () => {
        const res = await GET(new Request("http://x/api/cron/abandoned-cart-recovery"));
        expect(res.status).toBe(401);
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
    });

    it("refuses a caller presenting the wrong secret", async () => {
        const res = await GET(
            new Request("http://x/api/cron/abandoned-cart-recovery", {
                headers: { authorization: "Bearer wrong" },
            }),
        );
        expect(res.status).toBe(401);
        expect(sendCartRecoveryMessage).not.toHaveBeenCalled();
    });
});
