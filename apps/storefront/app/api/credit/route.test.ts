import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { creditCookieValue } from "@scheniders/shared";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));

import { POST } from "./route";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const OTHER_TENANT = "0e0e0e0e-b5a6-4789-8f12-cd34ef567890";
const CODE = "0123456789abcdef0123";

function install({ allowed = true, down = false } = {}) {
  const fake = createFakeSupabase(
    {},
    {
      rpc: {
        consume_rate_limit: () => ({ data: [{ allowed, remaining: 1, reset_at: new Date().toISOString() }], error: null }),
        customer_credit_by_link: (args: Row) =>
          down
            ? { data: null, error: { message: "timeout" } }
            : { data: [{ left_iqd: 5000, last_day: "2027-02-22", same_phone: args._phone === "07701234567" }], error: null },
      },
    },
  );
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

const ask = (body: unknown, cookie = creditCookieValue(TENANT, CODE)) =>
  POST(
    new NextRequest("http://x/api/credit", {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie: `sb_credit=${cookie}` } : {}) },
      body: JSON.stringify(body),
    }),
  );
const asked = (fake: ReturnType<typeof install>) => fake.rpcCalls.filter((c) => c.fn === "customer_credit_by_link");

beforeEach(() => vi.clearAllMocks());

describe("POST /api/credit", () => {
  it("tells the holder of the link what waits, and whether the number is the one", async () => {
    const fake = install();
    expect(await (await ask({ tenant_id: TENANT })).json()).toEqual({ left: 5000, samePhone: false });
    expect(await (await ask({ tenant_id: TENANT, phone: "+964 770 123 4567" })).json()).toEqual({ left: 5000, samePhone: true });
    expect(asked(fake)[1]?.args).toEqual({ _tenant_id: TENANT, _code: CODE, _phone: "07701234567" });
  });

  it("answers nothing about a number without the link, or with another shop's", async () => {
    const fake = install();
    expect(await (await ask({ tenant_id: TENANT, phone: "07701234567" }, "")).json()).toEqual({ left: 0, samePhone: false });
    expect(await (await ask({ tenant_id: OTHER_TENANT, phone: "07701234567" })).json()).toEqual({ left: 0, samePhone: false });
    expect(asked(fake)).toHaveLength(0);
  });

  it("stops a caller who asks too often, before the database is read", async () => {
    const fake = install({ allowed: false });
    expect((await ask({ tenant_id: TENANT })).status).toBe(429);
    expect(asked(fake)).toHaveLength(0);
  });

  it("refuses a bad body and says so when the read fails", async () => {
    install({ down: true });
    expect((await ask({ tenant_id: "x" })).status).toBe(400);
    expect((await ask({ tenant_id: TENANT })).status).toBe(503);
  });
});
