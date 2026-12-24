import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

// =====================================================================
// Placing an order waits on the database as few times as it can.
// =====================================================================
// Each database round trip from the function costs ~65 ms, and the shopper
// is watching the order button spin the whole time. The reads that do not
// depend on each other go out together: the three gate reads (store, earlier
// order with this key, bot verdict), then the five catalogue reads (products,
// sold-by-variant, variants, price breaks, bumps). Checked one after another
// they made a plain order wait nine times. Marking the phone's abandoned cart
// recovered and the ad-platform purchase run after the response (next/server
// `after`), so the shopper never waits on them. This suite fails if a change
// puts the reads back in a row or the follow-up work back before the answer.
//
// How it counts: every query is held until the test releases the whole
// waiting batch at once. One release is one round trip, so the count is the
// number of times the order had to wait on the database.
// =====================================================================

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/capi", () => ({ sendPurchaseCapi: vi.fn() }));
vi.mock("@/lib/draft-view", () => ({ isDraftViewRequest: vi.fn(async () => false) }));
vi.mock("@/lib/order-confirmation-queue", () => ({ queueOrderConfirmation: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/checkout-rate-limit", () => ({ checkoutRateLimited: async () => null, countPlacedOrder: async () => undefined }));

import { submitCheckout } from "./checkout";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const PERFUME = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";

function tables(): Record<string, Row[]> {
  return {
    tenants: [
      {
        id: TENANT,
        status: "active",
        restrictions: null,
        store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } } } },
      },
    ],
    products: [
      {
        id: PERFUME,
        tenant_id: TENANT,
        name: "Perfume",
        short_name: null,
        price: 35000,
        website_price: null,
        status: "active",
        is_visible: true,
        is_archived: false,
        is_supply: false,
        stock_quantity: 50,
        reserved_quantity: 0,
      },
    ],
    product_variants: [],
    product_tiered_pricing: [],
    product_order_bumps: [],
    orders: [],
    abandoned_carts: [],
  };
}

/** Wraps the fake so every query waits until `release()` lets the batch go. */
function heldDatabase() {
  const fake = createFakeSupabase(tables(), {
    rpc: {
      create_storefront_order: () => ({
        data: { id: "11111111-1111-4111-8111-111111111111", order_id: "SH-0001" },
        error: null,
      }),
    },
  });
  const waiting: Array<() => void> = [];
  const hold = <T>(answer: () => PromiseLike<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      waiting.push(() => {
        answer().then(resolve, reject);
      });
    });

  const QUERY_ENDS = new Set<PropertyKey>(["maybeSingle", "single"]);
  const holdChain = (chain: object): object =>
    new Proxy(chain, {
      get(target, prop) {
        const value: unknown = Reflect.get(target, prop);
        if (typeof value !== "function") return value;
        if (prop === "then") {
          // `target` is the double's own thenable chain, so resolving it runs
          // the query; only the moment it answers is held.
          return (onOk?: (v: unknown) => unknown, onFail?: (e: unknown) => unknown) =>
            hold(() => Promise.resolve(target as PromiseLike<unknown>)).then(onOk, onFail);
        }
        if (QUERY_ENDS.has(prop)) {
          return (...args: unknown[]) => hold(() => value.apply(target, args));
        }
        return (...args: unknown[]) => holdChain(value.apply(target, args));
      },
    });

  // The double's client is typed as the real one; the hold only needs its
  // two entry points, by name.
  const inner = fake.client as unknown as {
    from: (table: string) => object;
    rpc: (fn: string, args: Row) => PromiseLike<unknown>;
  };
  const client = {
    from: (table: string) => holdChain(inner.from(table)),
    rpc: (fn: string, args: Row) => hold(() => inner.rpc(fn, args)),
  } as unknown as ReturnType<typeof createSupabaseServiceClient>;

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  /** Runs the order, releasing one batch at a time; returns the batch count. */
  async function count<T>(run: Promise<T>): Promise<{ result: T; roundTrips: number }> {
    let finished = false;
    let result: T | undefined;
    const done = run.then((r) => {
      finished = true;
      result = r;
    });
    let roundTrips = 0;
    for (let idle = 0; !finished && idle < 50; ) {
      await settle();
      if (waiting.length === 0) {
        idle += 1;
        continue;
      }
      idle = 0;
      roundTrips += 1;
      for (const go of waiting.splice(0)) go();
    }
    await done;
    return { result: result as T, roundTrips };
  }

  return { fake, client, count };
}

beforeEach(() => vi.clearAllMocks());

describe("database waits while placing an order", () => {
  it("places a plain order in four waits: gates, catalogue, risk, order", async () => {
    const db = heldDatabase();
    vi.mocked(createSupabaseServiceClient).mockReturnValue(db.client);
    const { result, roundTrips } = await db.count(
      submitCheckout({
        tenantId: TENANT,
        idempotencyKey: "k-round-trips-0001",
        customer: {
          customer_name: "Ali Hassan",
          phone: "07701234567",
          governorate_code: "BG",
          city: "Baghdad",
          address_details: "Street 14",
        },
        items: [{ product_id: PERFUME, variant_id: null, name: "x", variant_name: null, price: 35000, quantity: 1 }],
      }),
    );
    expect(result.success).toBe(true);
    expect(db.fake.rpcCalls.some((c) => c.fn === "create_storefront_order")).toBe(true);
    expect(roundTrips).toBe(4);
  });
});
