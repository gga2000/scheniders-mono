import { describe, it, expect, vi, beforeEach } from "vitest";

const { rpc, consumeRateLimit, rateLimitSpent } = vi.hoisted(() => ({
  rpc: vi.fn(),
  consumeRateLimit: vi.fn(),
  rateLimitSpent: vi.fn(),
}));
// lookup_order is EXECUTE-granted to service_role only (migration
// 20261021090300): called with the anon key it is a limiter-free oracle. The
// route must go through the service client; any other client is a failure.
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => {
    throw new Error("lookup_order must be called with the service client");
  }),
}));

vi.mock("@/lib/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/rate-limit")>();
  return { ...actual, consumeRateLimit, rateLimitSpent };
});

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { POST } from "./route";
import { ORDER_PAGE_COOKIE, verifyOrderPageToken } from "@scheniders/shared/order-page-token";
import { phoneBucket } from "@/lib/rate-limit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { createFakeSupabase, type FakeSupabaseOptions, type Row } from "@/lib/testing/fake-supabase";

const TENANT = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const OTHER_TENANT = "0e0e0e0e-e5f6-4789-ab12-cd34ef567890";
const ORDER_ID = "11111111-1111-4111-8111-111111111111";

/** The service client: the RPCs as each test answers them, and the tables
 *  the route reads beside them. */
function install(t: { orders?: Row[]; whatsapp_logs?: Row[] } = {}, options: FakeSupabaseOptions = {}) {
  const fake = createFakeSupabase({ orders: t.orders ?? [], whatsapp_logs: t.whatsapp_logs ?? [] }, options);
  vi.mocked(createSupabaseServiceClient).mockReturnValue(Object.assign(fake.client, { rpc }));
  return fake;
}

const orderRow = (over: Row = {}): Row => ({
  id: ORDER_ID,
  order_id: "4260910007",
  tenant_id: TENANT,
  deleted_at: null,
  ...over,
});

const sentLog = (over: Row = {}): Row => ({
  id: "log-1",
  order_uuid: ORDER_ID,
  order_id: "4260910007",
  tenant_id: TENANT,
  direction: "outbound",
  template_name: "cod_order_confirm",
  status: "sent",
  ...over,
});

function req(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("http://x/api/orders/lookup", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const ok = { allowed: true, remaining: 5, retryAfterSeconds: 0 };
const ROW = {
  order_number: "4260910007",
  status: "shipped",
  customer_name: "علي",
  governorate: "BG",
  stage: "shipped",
  review_product_slug: "fusion",
};

beforeEach(() => {
  vi.clearAllMocks();
  consumeRateLimit.mockResolvedValue(ok);
  rateLimitSpent.mockResolvedValue({ spent: 0, retryAfterSeconds: 0 });
  install();
});

/** The ten-minute tracking buckets, apart from the day's wrong-guess ones. */
const trackCalls = () => consumeRateLimit.mock.calls.filter((c) => String(c[0]).startsWith("track:"));

describe("POST /api/orders/lookup", () => {
  it("400s without a phone or a valid tenant, before touching the limiter or the RPC", async () => {
    expect((await POST(req({ tenant_id: TENANT, order_number: "4260910007" }))).status).toBe(400);
    expect((await POST(req({ tenant_id: "nope", order_number: "1", phone: "07701234567" }))).status).toBe(400);
    expect((await POST(req({ tenant_id: TENANT, order_number: "1".repeat(41), phone: "07701234567" }))).status).toBe(400);
    expect(consumeRateLimit).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("passes tenant, phone and order number to lookup_order, and returns only the public fields", async () => {
    rpc.mockResolvedValue({ data: [{ ...ROW, phone: "07701234567", total: 99 }], error: null });
    const res = await POST(req({ tenant_id: TENANT, order_number: "4260910007", phone: "0770 123 4567" }));
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("lookup_order", {
      p_tenant_id: TENANT,
      p_phone: "07701234567",
      p_order_number: "4260910007",
    });
    // Whatever the RPC returns, the response is the fixed allow-list.
    expect(Object.keys(await res.json()).sort()).toEqual(
      ["confirmation_sent", "customer_name", "governorate", "order_number", "review_product_slug", "stage", "status"].sort(),
    );
  });

  it.each([
    ["٠٧٧٠ ١٢٣ ٤٥٦٧", "٤٢٦٠٩١٠٠٠٧"],
    ["۰۷۷۰۱۲۳۴۵۶۷", "#4260910007"],
    ["00964 770 123 4567", "# 4260 910 007"],
    ["+9647701234567", "\u20684260910007\u2069"],
  ])("reads %s and %s as the same phone and number", async (phone, order_number) => {
    rpc.mockResolvedValue({ data: [ROW], error: null });
    expect((await POST(req({ tenant_id: TENANT, order_number, phone }))).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("lookup_order", {
      p_tenant_id: TENANT,
      p_phone: "07701234567",
      p_order_number: "4260910007",
    });
  });

  it("opens the order's page to look only, and only when asked with a match", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-key");
    install({ orders: [orderRow()] });
    const ask = { tenant_id: TENANT, order_number: "4260910007", phone: "07701234567", open_page: true };
    const cookie = (res: Response) => /fm_orders=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
    expect(ORDER_PAGE_COOKIE).toBe("fm_orders");
    rpc.mockResolvedValue({ data: [ROW], error: null });
    expect(verifyOrderPageToken(cookie(await POST(req(ask))), "test-key")).toMatchObject({ tenantId: TENANT, orderId: ORDER_ID, level: "view" });
    expect(cookie(await POST(req({ ...ask, open_page: undefined })))).toBeUndefined();
    rpc.mockResolvedValue({ data: [], error: null });
    expect(cookie(await POST(req(ask)))).toBeUndefined();
  });

  it("404s when the phone does not own the order", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const res = await POST(req({ tenant_id: TENANT, order_number: "4260910007", phone: "07709999999" }));
    expect(res.status).toBe(404);
  });

  it("limits per IP, per order and per hashed phone — never keying on the raw number", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await POST(req({ tenant_id: TENANT, order_number: "4260910007", phone: "07701234567" }, { "x-forwarded-for": "203.0.113.7, 10.0.0.1" }));
    const keys = consumeRateLimit.mock.calls.map((c) => String(c[0]));
    expect(keys).toContain("track:ip:203.0.113.7");
    expect(keys).toContain(`track:order:${TENANT}:4260910007`);
    expect(keys.some((k) => k.startsWith("track:phone:"))).toBe(true);
    expect(keys.join(" ")).not.toContain("7701234567");
    // Every bucket states its failure mode; the ten-minute tracking ones fail open.
    for (const call of trackCalls()) expect(call[3]).toBe("fail-open");
  });

  it("skips the per-IP bucket when the edge reports no address", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await POST(req({ tenant_id: TENANT, order_number: "4260910007", phone: "07701234567" }));
    const keys = trackCalls().map((c) => String(c[0]));
    expect(keys.some((k) => k.startsWith("track:ip:"))).toBe(false);
    expect(keys).toHaveLength(2);
  });

  it("buckets the same phone together however it is typed", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await POST(req({ tenant_id: TENANT, order_number: "1", phone: "07701234567" }));
    await POST(req({ tenant_id: TENANT, order_number: "2", phone: "+964 770 123 4567" }));
    const phoneKeys = consumeRateLimit.mock.calls.map((c) => String(c[0])).filter((k) => k.startsWith("track:phone:"));
    expect(phoneKeys).toHaveLength(2);
    expect(phoneKeys[0]).toBe(phoneKeys[1]);
  });

  it("429s with Retry-After, without calling the RPC, when any bucket is exhausted", async () => {
    consumeRateLimit
      .mockResolvedValueOnce(ok)
      .mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterSeconds: 120 })
      .mockResolvedValueOnce(ok);
    const res = await POST(req({ tenant_id: TENANT, order_number: "4260910007", phone: "07701234567" }, { "x-real-ip": "198.51.100.2" }));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(rpc).not.toHaveBeenCalled();
  });

  // Round 3 (G#7): for a known phone and day about 1,000 order numbers are
  // left, and the ten-minute buckets let that many through in hours. Wrong
  // guesses also spend a day's budget per phone and per IP, shared with the
  // loyalty proof (lib/loyalty-proof.ts), fail-closed.
  describe("the day's wrong guesses", () => {
    const PHONE_KEY = `proof-miss:phone:${phoneBucket(TENANT, "07701234567")}`;
    const missCalls = () => consumeRateLimit.mock.calls.filter((c) => String(c[0]).startsWith("proof-miss:"));

    it("spends one from the phone's and the address's day budget on a wrong guess, fail-closed", async () => {
      rpc.mockResolvedValue({ data: [], error: null });
      const res = await POST(req({ tenant_id: TENANT, order_number: "4260910007", phone: "+964 770 123 4567" }, { "x-real-ip": "198.51.100.2" }));
      expect(res.status).toBe(404);
      expect(missCalls()).toEqual([
        [PHONE_KEY, 20, 86_400, "fail-closed"],
        [PHONE_KEY.replace("proof-miss:phone:", "proof-miss:phone-week:"), 30, 604_800, "fail-closed"],
        [`proof-miss:ip:${TENANT}:198.51.100.2`, 200, 86_400, "fail-closed"],
      ]);
    });

    it("spends nothing from it on a right answer, so the live refresh of one's own order never runs it down", async () => {
      rpc.mockResolvedValue({ data: [ROW], error: null });
      for (let i = 0; i < 30; i++) {
        expect((await POST(req({ tenant_id: TENANT, order_number: "4260910007", phone: "07701234567" }))).status).toBe(200);
      }
      expect(missCalls()).toEqual([]);
    });

    it("429s without asking lookup_order once the phone's day is used up", async () => {
      rateLimitSpent.mockImplementation(async (key: string) =>
        key === PHONE_KEY ? { spent: 20, retryAfterSeconds: 50_000 } : { spent: 0, retryAfterSeconds: 0 },
      );
      const res = await POST(req({ tenant_id: TENANT, order_number: "4260910008", phone: "0770 123 4567" }, { "x-real-ip": "198.51.100.2" }));
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("50000");
      expect(rpc).not.toHaveBeenCalled();
      expect(rateLimitSpent).toHaveBeenCalledWith(PHONE_KEY, 86_400);
    });

    it("429s for the rest of the week once the phone's week is used up, though its day is not (IA-R4-02)", async () => {
      const WEEK_KEY = PHONE_KEY.replace("proof-miss:phone:", "proof-miss:phone-week:");
      rateLimitSpent.mockImplementation(async (key: string) =>
        key === WEEK_KEY ? { spent: 30, retryAfterSeconds: 400_000 } : { spent: 0, retryAfterSeconds: 0 },
      );
      const res = await POST(req({ tenant_id: TENANT, order_number: "4260910009", phone: "0770 123 4567" }, { "x-real-ip": "198.51.100.2" }));
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("400000");
      expect(rpc).not.toHaveBeenCalled();
      expect(rateLimitSpent).toHaveBeenCalledWith(WEEK_KEY, 604_800);
    });

    it("429s once the address's day is used up, whatever the phone", async () => {
      rateLimitSpent.mockImplementation(async (key: string) =>
        key === `proof-miss:ip:${TENANT}:198.51.100.2` ? { spent: 200, retryAfterSeconds: 300 } : { spent: 0, retryAfterSeconds: 0 },
      );
      const res = await POST(req({ tenant_id: TENANT, order_number: "4260910008", phone: "07801234567" }, { "x-real-ip": "198.51.100.2" }));
      expect(res.status).toBe(429);
      expect(rpc).not.toHaveBeenCalled();
    });

    it("fails closed when the day's budget cannot be read", async () => {
      rateLimitSpent.mockResolvedValue(null);
      const res = await POST(req({ tenant_id: TENANT, order_number: "4260910007", phone: "07701234567" }));
      expect(res.status).toBe(429);
      expect(rpc).not.toHaveBeenCalled();
    });

    it("leaves the phone-only list out of it: it names no order", async () => {
      rateLimitSpent.mockResolvedValue(null);
      rpc.mockResolvedValue({ data: [], error: null });
      expect((await POST(req({ tenant_id: TENANT, phone: "07701234567" }))).status).toBe(404);
      expect(rateLimitSpent).not.toHaveBeenCalled();
      expect(missCalls()).toEqual([]);
    });
  });

  describe("phone only", () => {
    const PHONE_ROW = { order_number: "4260910007", stage: "shipped", placed_at: "2026-10-30T10:00:00+00:00", item_count: 2 };

    it("lists the phone's latest orders through lookup_orders_by_phone, masked", async () => {
      rpc.mockResolvedValue({ data: [{ ...PHONE_ROW, customer_name: "Ali" }], error: null });
      const res = await POST(req({ tenant_id: TENANT, phone: "07701234567" }));
      expect(res.status).toBe(200);
      expect(rpc).toHaveBeenCalledWith("lookup_orders_by_phone", { p_tenant_id: TENANT, p_phone: "07701234567" });
      const body = (await res.json()) as { orders: Record<string, unknown>[] };
      expect(body.orders).toHaveLength(1);
      // No name, no governorate: the phone alone is not proof enough.
      expect(Object.keys(body.orders[0] ?? {}).sort()).toEqual([
        "confirmation_sent",
        "item_count",
        "order_number",
        "placed_at",
        "stage",
      ]);
    });

    it("never returns a full order number: phone + number is the loyalty proof", async () => {
      rpc.mockResolvedValue({
        data: [PHONE_ROW, { ...PHONE_ROW, order_number: "RTN-4260910007-1" }, { ...PHONE_ROW, order_number: "12" }],
        error: null,
      });
      const res = await POST(req({ tenant_id: TENANT, phone: "07701234567" }));
      const body = (await res.json()) as { orders: { order_number: string }[] };
      expect(body.orders.map((o) => o.order_number)).toEqual(["•••", "•••", "•••"]);
      expect(JSON.stringify(body)).not.toContain("4260910007");
    });

    it("treats a blank order number as phone only", async () => {
      rpc.mockResolvedValue({ data: [PHONE_ROW], error: null });
      await POST(req({ tenant_id: TENANT, order_number: "   ", phone: "07701234567" }));
      expect(rpc).toHaveBeenCalledWith("lookup_orders_by_phone", expect.anything());
    });

    it("404s when the phone has no orders", async () => {
      rpc.mockResolvedValue({ data: [], error: null });
      expect((await POST(req({ tenant_id: TENANT, phone: "07709999999" }))).status).toBe(404);
    });

    it("500s on an RPC error", async () => {
      rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      expect((await POST(req({ tenant_id: TENANT, phone: "07701234567" }))).status).toBe(500);
    });

    it("is bounded by the per-phone bucket, with no per-order bucket", async () => {
      rpc.mockResolvedValue({ data: [], error: null });
      await POST(req({ tenant_id: TENANT, phone: "07701234567" }, { "x-real-ip": "198.51.100.2" }));
      const keys = consumeRateLimit.mock.calls.map((c) => String(c[0]));
      expect(keys.some((k) => k.startsWith("track:order:"))).toBe(false);
      expect(keys.some((k) => k.startsWith("track:phone:"))).toBe(true);
      expect(keys.some((k) => k.startsWith("track:ip:"))).toBe(true);
    });
  });

  // The tracker names WhatsApp only for an order whose confirmation the
  // platform logged as sent: the same fact the thank-you call card reads.
  describe("whether the shop's WhatsApp confirmation went out", () => {
    const single = () => req({ tenant_id: TENANT, order_number: "4260910007", phone: "07701234567" });
    const phoneOnly = () => req({ tenant_id: TENANT, phone: "07701234567" });
    const PHONE_ROW = { order_number: "4260910007", stage: "awaiting_confirmation", placed_at: "2026-10-30T10:00:00+00:00", item_count: 2 };

    beforeEach(() => {
      rpc.mockImplementation((fn: string) =>
        Promise.resolve(
          fn === "lookup_order"
            ? { data: [{ ...ROW, stage: "awaiting_confirmation", status: "confirmed" }], error: null }
            : { data: [PHONE_ROW, { ...PHONE_ROW, order_number: "4260910008" }], error: null },
        ),
      );
    });

    it("says so for an order whose confirmation the platform logged as sent", async () => {
      install({ orders: [orderRow()], whatsapp_logs: [sentLog()] });
      expect((await (await POST(single())).json()).confirmation_sent).toBe(true);
    });

    it("counts the shop's custom confirmation template as the confirmation", async () => {
      install({ orders: [orderRow()], whatsapp_logs: [sentLog({ template_name: "custom_confirmation_100095_2" })] });
      expect((await (await POST(single())).json()).confirmation_sent).toBe(true);
    });

    it.each([
      ["no message at all", []],
      ["a failed send", [sentLog({ status: "failed" })]],
      ["a reminder, not the confirmation", [sentLog({ template_name: "order_reminder" })]],
      ["an inbound reply", [sentLog({ direction: "inbound", status: "received" })]],
      ["another tenant's row for the same order", [sentLog({ tenant_id: OTHER_TENANT })]],
      ["another order's send", [sentLog({ order_uuid: "22222222-2222-4222-8222-222222222222" })]],
    ])("says not sent for %s", async (_label, logs) => {
      install({ orders: [orderRow()], whatsapp_logs: logs });
      expect((await (await POST(single())).json()).confirmation_sent).toBe(false);
    });

    it("never reads another tenant's order of the same number", async () => {
      install({ orders: [orderRow({ tenant_id: OTHER_TENANT })], whatsapp_logs: [sentLog({ tenant_id: OTHER_TENANT })] });
      expect((await (await POST(single())).json()).confirmation_sent).toBe(false);
    });

    it("answers each order of a phone's list, still masked", async () => {
      install({
        orders: [orderRow(), orderRow({ id: "22222222-2222-4222-8222-222222222222", order_id: "4260910008" })],
        whatsapp_logs: [sentLog()],
      });
      const body = (await (await POST(phoneOnly())).json()) as { orders: { order_number: string; confirmation_sent: boolean }[] };
      expect(body.orders.map((o) => o.confirmation_sent)).toEqual([true, false]);
      expect(JSON.stringify(body)).not.toContain("4260910007");
    });

    it.each(["orders", "whatsapp_logs"])(
      "still tracks the order, as not sent, when %s cannot be read",
      async (table) => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        install({ orders: [orderRow()], whatsapp_logs: [sentLog()] }, { failingTables: [table] });
        const res = await POST(single());
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.stage).toBe("awaiting_confirmation");
        expect(body.confirmation_sent).toBe(false);
      },
    );
  });

  // The lookup functions name a stage as a sale's, so a return on its way
  // read "your order is on its way, you pay cash".
  describe("a return, and the cash at the door", () => {
    const RETURN = "RTN-4260910007-1";
    const sale = (over: Row = {}) => orderRow({ status: "in_transit", price: 20000, delivery_fee: 5000, payment_status: "pending", ...over });
    const refund = (over: Row = {}) =>
      orderRow({ id: "33333333-3333-4333-8333-333333333333", order_id: RETURN, status: "in_transit", is_return: true, price: -20000, delivery_fee: 5000, ...over });
    const ask = async (order: Row) => {
      const number = String(order.order_id);
      install({ orders: [order] });
      rpc.mockResolvedValue({ data: [{ ...ROW, order_number: number }], error: null });
      return (await POST(req({ tenant_id: TENANT, order_number: number, phone: "07701234567" }))).json();
    };

    it("says the courier comes for the piece, and hands the money over", async () => {
      expect(await ask(refund())).toMatchObject({ stage: "pickup", door_cash: "pay", is_return: true });
      expect(await ask(refund({ status: "return_pending" }))).toMatchObject({ stage: "pickup" });
      expect(await ask(refund({ status: "refund_delivered" }))).toMatchObject({ stage: "refunded" });
    });

    it("leaves a sale the lookup's stage, and says which way its cash goes, never how much", async () => {
      const cod = await ask(sale());
      expect(cod).toMatchObject({ stage: "shipped", door_cash: "collect" });
      expect(cod).not.toHaveProperty("is_return");
      expect(JSON.stringify(cod)).not.toMatch(/20000|25000|5000/);
      expect(await ask(sale({ payment_status: "prepaid" }))).toMatchObject({ stage: "shipped", door_cash: "none" });
      expect(await ask(sale({ is_gift: true, payer: "sender" }))).toMatchObject({ door_cash: "none" });
    });

    it("tells a phone's return from its sale", async () => {
      install({ orders: [sale(), refund()] });
      const row = { stage: "shipped", placed_at: "2026-10-30T10:00:00+00:00", item_count: 1 };
      rpc.mockResolvedValue({ data: [{ ...row, order_number: RETURN }, { ...row, order_number: "4260910007" }], error: null });
      const body = (await (await POST(req({ tenant_id: TENANT, phone: "07701234567" }))).json()) as { orders: Record<string, unknown>[] };
      expect(body.orders.map((o) => [o.stage, o.door_cash])).toEqual([["pickup", "pay"], ["shipped", "collect"]]);
      // Nothing more leaves for a phone alone.
      expect(Object.keys(body.orders[0] ?? {}).sort()).toEqual(["confirmation_sent", "door_cash", "is_return", "item_count", "order_number", "placed_at", "stage"]);
    });

    it("never reads another tenant's order of the same number", async () => {
      expect(await ask(refund({ tenant_id: OTHER_TENANT }))).toMatchObject({ stage: "shipped" });
    });
  });
});
