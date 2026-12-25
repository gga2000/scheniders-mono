import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { creditCookieValue } from "@scheniders/shared";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
vi.mock("@/lib/route-guards", () => ({ requireStoreTenant: vi.fn(async () => ({ id: TENANT })) }));

import { GET } from "./route";

const CODE = "0123456789abcdef0123";
const open = (code: string, base?: string) =>
  GET(new NextRequest(`https://shop.example/c/${code}`, { headers: base === undefined ? {} : { "x-store-base": base } }), {
    params: Promise.resolve({ tenant: "shop", code }),
  });

describe("GET /c/<code>", () => {
  it("remembers the code for this shop and opens the store on the same host", async () => {
    const res = await open(CODE, "");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.cookies.get("sb_credit")?.value).toBe(creditCookieValue(TENANT, CODE));
  });

  it("opens the store with nothing remembered for a broken code", async () => {
    const res = await open("not-a-code");
    expect(res.headers.get("location")).toBe("/s/shop");
    expect(res.cookies.get("sb_credit")).toBeUndefined();
  });
});
