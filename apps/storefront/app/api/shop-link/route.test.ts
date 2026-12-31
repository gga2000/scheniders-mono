import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, type FakeSupabaseOptions, type Row } from "@/lib/testing/fake-supabase";
import { idOf } from "@/lib/testing/shop-page-rows";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));

import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { POST } from "./route";

const LINK = { tenant_id: idOf(500), code: "0123456789abcdef01234567" };
const ITEM = { product_id: idOf(1), variant_id: null, qty: 24, price: 10_000 };
const ASK = { ...LINK, say: "ask", id: idOf(7), items: [ITEM], note: "بسرعة" };
const DONE = () => ({ data: { ok: true }, error: null });
const room = (allowed: boolean) => () => ({ data: [{ allowed, remaining: 0, reset_at: new Date(Date.now() + 60_000).toISOString() }], error: null });

function install(rpc: FakeSupabaseOptions["rpc"] = {}) {
  const fake = createFakeSupabase({}, { rpc: { consume_rate_limit: room(true), wholesale_link_say: DONE, wholesale_link_ask: DONE, wholesale_link_drop_ask: DONE, wholesale_link_plan: DONE, ...rpc } });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return () => fake.rpcCalls.filter((call) => call.fn !== "consume_rate_limit");
}

const say = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("http://x/api/shop-link", { method: "POST", headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 (iPhone) Safari", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => vi.clearAllMocks());

describe("/api/shop-link", () => {
  const link: Row = { p_tenant_id: LINK.tenant_id, p_code: LINK.code };
  it.each([
    [{ ...LINK, say: "seen" }, "wholesale_link_say", { ...link, p_what: "seen" }],
    [{ ...LINK, say: "agree", balance: -5 }, "wholesale_link_say", { ...link, p_what: "agree", p_balance: -5 }],
    [{ ...LINK, say: "differ", balance: 5 }, "wholesale_link_say", { ...link, p_what: "differ", p_balance: 5 }],
    [ASK, "wholesale_link_ask", { ...link, p_id: ASK.id, p_items: [ITEM], p_note: ASK.note }],
    [{ ...LINK, say: "drop", id: idOf(7) }, "wholesale_link_drop_ask", { ...link, p_ask_id: idOf(7) }],
    [{ ...LINK, say: "plan", id: idOf(9) }, "wholesale_link_plan", { ...link, p_id: idOf(9) }],
  ])("hands %j on with the link it came from", async (body, fn, args) => {
    const calls = install();
    const res = await say(body);
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(calls()).toEqual([{ fn, args }]);
  });

  it.each([
    "not json",
    {},
    { ...LINK, say: "pay", amount: 5 },
    { ...LINK, code: "short", say: "seen" },
    { ...ASK, items: [] },
    { ...ASK, items: [{ ...ITEM, qty: 13 }] },
    { ...ASK, items: [{ ...ITEM, price: 0 }] },
    { ...ASK, items: [{ ...ITEM, price: 0.5 }] },
    { ...ASK, note: "س".repeat(201) },
  ])("refuses %j before the database hears it", async (body) => {
    const calls = install();
    expect((await say(body)).status).toBe(400);
    expect(calls()).toEqual([]);
  });

  it("passes on why nothing was written", async () => {
    install({ wholesale_link_ask: () => ({ data: { ok: false, reason: "price" }, error: null }) });
    const res = await say(ASK);
    expect([res.status, await res.json()]).toEqual([200, { ok: false, reason: "price" }]);
  });

  it("does not take a chat app's preview for the shop", async () => {
    const calls = install();
    expect((await say({ ...LINK, say: "seen" }, { "user-agent": "facebookexternalhit/1.1" })).status).toBe(200);
    expect(calls()).toEqual([]);
  });

  it("stops at too many", async () => {
    const calls = install({ consume_rate_limit: room(false) });
    const res = await say(ASK);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(calls()).toEqual([]);
  });

  it("answers trouble as trouble, and keeps its words to itself", async () => {
    const seen = vi.spyOn(console, "error").mockImplementation(() => undefined);
    install({ wholesale_link_ask: () => ({ data: null, error: { message: "secret table" } }) });
    const res = await say(ASK);
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("secret");
    install({ wholesale_link_ask: () => ({ data: { what: 1 }, error: null }) });
    expect((await say(ASK)).status).toBe(500);
    seen.mockRestore();
  });
});
