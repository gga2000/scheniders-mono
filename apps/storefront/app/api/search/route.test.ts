import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/route-guards", () => ({ resolveStoreTenant: vi.fn() }));
vi.mock("@/lib/queries", () => ({ listProducts: vi.fn() }));
vi.mock("@/lib/rate-limit", async (original) => ({
  ...(await original<typeof import("@/lib/rate-limit")>()),
  consumeRateLimit: vi.fn(async () => ({ allowed: true })),
}));

import { listProducts } from "@/lib/queries";
import { consumeRateLimit } from "@/lib/rate-limit";
import { resolveStoreTenant } from "@/lib/route-guards";
import { GET } from "./route";

const ask = (headers: Record<string, string>, query = "") =>
  GET(new Request(`http://localhost:3001/api/search${query}`, { headers: { "x-forwarded-for": "203.0.113.7", ...headers } }));

beforeEach(() => {
  vi.mocked(resolveStoreTenant).mockReset().mockResolvedValue({ id: "tenant-a", store_config_v2: null } as never);
  vi.mocked(listProducts).mockReset().mockResolvedValue([
    { id: "p", name: "خير فيوجن", price: 36_750, stock_quantity: 2, reserved_quantity: 0, is_archived: false, cost: 9_000 } as never,
  ]);
  vi.mocked(consumeRateLimit).mockReset().mockResolvedValue({ allowed: true } as never);
});

describe("GET /api/search", () => {
  it("lists the store whose address asked, whatever the query names", async () => {
    const res = await ask({ host: "acme.localhost:3001" }, "?tenant_id=tenant-b");
    expect(res.status).toBe(200);
    expect(resolveStoreTenant).toHaveBeenCalledWith("acme");
    expect(listProducts).toHaveBeenCalledWith("tenant-a", { withAttributes: true });
  });

  it("sends only what a card shows, and is never stored between shoppers", async () => {
    const res = await ask({ host: "acme.localhost:3001" });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect((await res.json()).entries).toEqual([
      { id: "p", href: "/products/p", name: "خير فيوجن", image: null, price: 36_750, was: null, buyable: true, names: "خير فيوجن", text: "" },
    ]);
  });

  it("counts a phone's visits per store, so one mobile network does not close every shop", async () => {
    await ask({ host: "acme.localhost:3001" });
    expect(consumeRateLimit).toHaveBeenCalledWith("search-list:ip:tenant-a:203.0.113.7", 60, 600, "fail-open");
  });

  it.each([
    ["?lang=en", "amber"],
    ["?lang=ar", "عنبر"],
    ["?lang=xx", "عنبر"],
    ["", "عنبر"],
  ])("holds the labels the page that asked shows (%s)", async (query, label) => {
    vi.mocked(resolveStoreTenant).mockResolvedValue({
      id: "tenant-a",
      store_config_v2: { enabled_locales: ["ar", "en"], default_locale: "ar" },
    } as never);
    vi.mocked(listProducts).mockResolvedValue([
      {
        id: "p",
        name: "خير فيوجن",
        price: 36_750,
        stock_quantity: 2,
        reserved_quantity: 0,
        is_archived: false,
        attributes: [
          {
            kind: "enum",
            value: "amber-key",
            def: { name_i18n: {} },
            option: { value: "amber-key", label_i18n: { ar: "عنبر", en: "Amber" } },
          },
        ],
      } as never,
    ]);
    const res = await ask({ host: "acme.localhost:3001" }, query);
    expect((await res.json()).entries[0].text.trim()).toBe(label);
  });

  it("answers no store with 404 and a flood with 429, reading no products", async () => {
    expect((await ask({ host: "localhost:3001" })).status).toBe(404);
    vi.mocked(consumeRateLimit).mockResolvedValue({ allowed: false } as never);
    expect((await ask({ host: "acme.localhost:3001" })).status).toBe(429);
    expect(listProducts).not.toHaveBeenCalled();
  });
});
