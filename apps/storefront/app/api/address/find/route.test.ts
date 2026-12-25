import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: () => ({ rpc }) }));
vi.mock("@/lib/rate-limit", () => ({ clientIp: vi.fn(() => "1.2.3.4"), consumeRateLimit: vi.fn(async () => ({ allowed: true, remaining: 1, retryAfterSeconds: 0 })) }));

import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { POST } from "./route";

const ask = (body: unknown) =>
  POST(new Request("http://x/api/address/find", { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }));
const KARRADA = { governorate_code: "BGD", place: "الكرادة", district: "الكرادة", confidence: 0.98, in_street: false, first_word: 1, words: 1, chars: 7 };

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: [KARRADA], error: null });
});

describe("POST /api/address/find", () => {
  it("asks the places list for the words of the address and keeps nothing", async () => {
    const res = await ask({ where: "بغداد الكرادة", street: "شارع 62", governorate: "BG" });
    expect(rpc).toHaveBeenCalledWith("iraq_find_address", { p_text: "بغداد الكرادة", p_street: "شارع 62", p_governorate_code: "BGD" });
    expect(await res.json()).toEqual({ places: [KARRADA] });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("refuses what the box never sends", async () => {
    for (const body of ["{", { where: "" }, { where: "ا".repeat(501), street: "", governorate: null }, { where: "بغداد", street: "", governorate: "Paris" }]) {
      expect((await ask(body)).status).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("slows one address down, but never everyone it cannot tell apart", async () => {
    vi.mocked(consumeRateLimit).mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterSeconds: 42 });
    const res = await ask({ where: "بغداد", street: "", governorate: null });
    expect([res.status, res.headers.get("retry-after")]).toEqual([429, "42"]);
    vi.clearAllMocks();
    vi.mocked(clientIp).mockReturnValueOnce("unknown");
    expect((await ask({ where: "بغداد", street: "", governorate: null })).status).toBe(200);
    expect(consumeRateLimit).not.toHaveBeenCalled();
  });

  it("says it failed, so the box offers the list of governorates", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    rpc.mockResolvedValue({ data: null, error: { message: "timeout" } });
    expect((await ask({ where: "بغداد", street: "", governorate: null })).status).toBe(500);
  });
});
