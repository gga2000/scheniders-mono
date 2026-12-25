import { beforeEach, describe, expect, it, vi } from "vitest";

const { jar, consumeRateLimit, runOrderPageAction, loadOrderPage, orderOnTheRoad } = vi.hoisted(() => ({
  jar: { value: undefined as string | undefined },
  consumeRateLimit: vi.fn(),
  runOrderPageAction: vi.fn(),
  loadOrderPage: vi.fn(),
  orderOnTheRoad: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (jar.value ? { value: jar.value } : undefined) }) }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn(() => ({})) }));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit }));
vi.mock("@/lib/order-page", async (original) => ({ ...(await original<typeof import("@/lib/order-page")>()), loadOrderPage, orderOnTheRoad }));
vi.mock("@/lib/order-page-actions", async (original) => ({ ...(await original<typeof import("@/lib/order-page-actions")>()), runOrderPageAction }));

import { signOrderPageToken } from "@scheniders/shared/order-page-token";
import { GET, POST } from "./route";

const TENANT = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const OTHER = "0e0e0e0e-e5f6-4789-ab12-cd34ef567890";
const ORDER = "11111111-1111-4111-8111-111111111111";
const SECRET = "test-key";

const read = (query: string) => GET(new Request(`https://shop.test/api/my-order?${query}`));
const write = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request("https://shop.test/api/my-order", {
      method: "POST",
      headers: { "content-type": "application/json", host: "shop.test", origin: "https://shop.test", ...headers },
      body: JSON.stringify(body),
    }),
  );
const confirm = { tenant_id: TENANT, order_id: ORDER, action: "confirm" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", SECRET);
  jar.value = signOrderPageToken({ tenantId: TENANT, orderId: ORDER, level: "full" }, SECRET);
  consumeRateLimit.mockResolvedValue({ allowed: true });
  runOrderPageAction.mockResolvedValue({ ok: true });
  loadOrderPage.mockResolvedValue({ orders: [] });
  orderOnTheRoad.mockResolvedValue(null);
});

describe("/api/my-order", () => {
  it("answers the same 404 without a cookie, at another store and for an order not held", async () => {
    expect((await read(`tenant_id=${OTHER}`)).status).toBe(404);
    expect((await write({ ...confirm, tenant_id: OTHER })).status).toBe(404);
    expect((await write({ ...confirm, order_id: OTHER })).status).toBe(404);
    jar.value = undefined;
    expect((await read(`tenant_id=${TENANT}`)).status).toBe(404);
    expect((await write(confirm)).status).toBe(404);
    expect(loadOrderPage).not.toHaveBeenCalled();
    expect(runOrderPageAction).not.toHaveBeenCalled();
  });

  it("reads the page with the signed grant and is never cached", async () => {
    const res = await read(`tenant_id=${TENANT}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(loadOrderPage.mock.calls[0]?.[2]).toMatchObject([{ orderId: ORDER, tenantId: TENANT, level: "full" }]);
  });

  it("takes a change from the store's own page only", async () => {
    expect((await write(confirm)).status).toBe(200);
    expect((await write(confirm, { origin: "https://evil.test" })).status).toBe(404);
    expect(runOrderPageAction).toHaveBeenCalledTimes(1);
  });

  it("refuses an unknown action, a spent limit and says why a change did not land", async () => {
    expect((await write({ ...confirm, action: "refund" })).status).toBe(400);
    consumeRateLimit.mockResolvedValueOnce({ allowed: false });
    expect((await write(confirm)).status).toBe(429);
    runOrderPageAction.mockResolvedValueOnce({ ok: false, error: "changed" });
    const res = await write(confirm);
    expect([res.status, await res.json()]).toEqual([409, { error: "changed" }]);
  });
});
