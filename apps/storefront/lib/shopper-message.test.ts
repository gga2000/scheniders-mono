import { beforeEach, describe, expect, it, vi } from "vitest";

const limiter = vi.hoisted(() => ({ consumeRateLimit: vi.fn(), clientIp: () => "1.2.3.4" }));
vi.mock("@/lib/rate-limit", () => limiter);
const server = vi.hoisted(() => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => server);

import { POST as ask } from "@/app/api/questions/route";
import { POST as wish } from "@/app/api/wishes/route";

const SHOP = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const PRODUCT = "a1b2c3d4-e5f6-4789-ab12-cd34ef567891";

/** A service client whose reads answer from `rows` and whose inserts are kept. */
function database(rows: Record<string, unknown>) {
  const inserted: Record<string, unknown>[] = [];
  server.createSupabaseServiceClient.mockReturnValue({
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
        single: async () => ({ data: { id: "q1" }, error: null }),
        insert: (row: Record<string, unknown>) => {
          inserted.push({ table, ...row });
          return Object.assign(Promise.resolve({ error: null }), chain);
        },
      };
      return chain;
    },
  });
  return inserted;
}
const shop = (finding: object = {}, status = "active") => ({ status, store_config_v2: { commerce: { finding } } });
const post = (body: unknown) => new Request("http://x/api", { method: "POST", body: JSON.stringify(body) });

beforeEach(() => {
  vi.clearAllMocks();
  limiter.consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 4 });
});

describe("POST /api/wishes", () => {
  it("saves the request with a clean number", async () => {
    const inserted = database({ tenants: shop() });
    const res = await wish(post({ tenant_id: SHOP, wanted: " ساعة حمراء ", searched: "ساعه", phone: "+964 770 123 4567" }));
    expect(res.status).toBe(200);
    expect(inserted).toEqual([{ table: "product_wishes", tenant_id: SHOP, wanted: "ساعة حمراء", searched: "ساعه", phone: "07701234567" }]);
  });

  it.each([
    ["a bad number", { tenant_id: SHOP, wanted: "ساعة", phone: "123" }, 400],
    ["one letter", { tenant_id: SHOP, wanted: "س" }, 400],
    ["no shop", { wanted: "ساعة" }, 400],
  ])("refuses %s", async (_name, body, status) => {
    const inserted = database({ tenants: shop() });
    expect((await wish(post(body))).status).toBe(status);
    expect(inserted).toEqual([]);
  });

  it("refuses a shop that is on hold or switched it off, and a visitor past the limit", async () => {
    const body = { tenant_id: SHOP, wanted: "ساعة" };
    let inserted = database({ tenants: shop({}, "suspended") });
    expect((await wish(post(body))).status).toBe(404);
    inserted = database({ tenants: shop({ wishes: false }) });
    expect((await wish(post(body))).status).toBe(404);
    limiter.consumeRateLimit.mockResolvedValue({ allowed: false, remaining: 0 });
    expect((await wish(post(body))).status).toBe(429);
    expect(inserted).toEqual([]);
  });
});

describe("POST /api/questions", () => {
  const body = { tenant_id: SHOP, product_id: PRODUCT, question: "شكد يثبت؟ 07701234567" };

  it("moves a number typed in the question to its own field", async () => {
    const inserted = database({ tenants: shop({ questions: true }), products: { id: PRODUCT } });
    const res = await ask(post(body));
    expect(await res.json()).toEqual({ id: "q1", text: "شكد يثبت؟", has_phone: true });
    expect(inserted[0]).toMatchObject({ question: "شكد يثبت؟", phone: "07701234567", tenant_id: SHOP });
  });

  it("refuses while questions are off, and a product the store does not show", async () => {
    let inserted = database({ tenants: shop(), products: { id: PRODUCT } });
    expect((await ask(post(body))).status).toBe(404);
    inserted = database({ tenants: shop({ questions: true }) });
    expect((await ask(post(body))).status).toBe(404);
    expect(inserted).toEqual([]);
  });
});
