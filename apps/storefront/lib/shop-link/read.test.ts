import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, type FakeSupabaseOptions } from "@/lib/testing/fake-supabase";
import { aPage, idOf } from "@/lib/testing/shop-page-rows";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));

import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { readShopPage } from "./read";

const TENANT = idOf(500);
const CODE = "0123456789abcdef01234567";

function install(rpc: FakeSupabaseOptions["rpc"]) {
  const fake = createFakeSupabase({}, { rpc });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

beforeEach(() => vi.clearAllMocks());

describe("reading a shop's page", () => {
  it("asks with the store it is in and the code, and gives the page", async () => {
    const fake = install({ wholesale_link_open: () => ({ data: aPage(), error: null }) });
    expect(await readShopPage(TENANT, CODE)).toEqual(aPage());
    expect(fake.rpcCalls).toEqual([{ fn: "wholesale_link_open", args: { p_tenant_id: TENANT, p_code: CODE } }]);
  });

  it("does not ask with something that is no code", async () => {
    const fake = install({});
    for (const code of ["", "abc", CODE.toUpperCase(), `${CODE}0`, `${CODE.slice(1)}'`]) expect(await readShopPage(TENANT, code)).toBeNull();
    expect(fake.rpcCalls).toEqual([]);
  });

  it("opens nothing for a closed link, and does not hide trouble behind that", async () => {
    install({ wholesale_link_open: () => ({ data: null, error: null }) });
    expect(await readShopPage(TENANT, CODE)).toBeNull();
    install({ wholesale_link_open: () => ({ data: null, error: { message: "down" } }) });
    await expect(readShopPage(TENANT, CODE)).rejects.toThrow("down");
  });

  it("drops a cost if the database ever sent one", async () => {
    install({ wholesale_link_open: () => ({ data: { ...aPage(), goods: aPage().goods.map((g) => ({ ...g, cost: 1 })) }, error: null }) });
    expect(JSON.stringify(await readShopPage(TENANT, CODE))).not.toContain("cost");
  });
});
