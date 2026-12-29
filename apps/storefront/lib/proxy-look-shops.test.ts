/**
 * A preview shop (lib/look-shops) is made of code: its calls go to the route
 * that keeps nothing, its pages track nobody, and search never lists it.
 */

import { describe, expect, it } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import { proxy } from "../proxy";

function open(host: string, path: string, init: { method?: string; headers?: Record<string, string> } = {}): NextResponse {
  return proxy(new NextRequest(new URL(`https://${host}${path}`), { method: init.method, headers: { host, ...init.headers } }));
}
const rewrittenTo = (res: NextResponse) => {
  const to = res.headers.get("x-middleware-rewrite");
  return to ? new URL(to).pathname : null;
};

describe("the calls of a shop in a look being tried on", () => {
  it("go where the shop's own calls go: it is a real shop", () => {
    expect(rewrittenTo(open("try-zahraa.localhost:3001", "/api/checkout/orders", { method: "POST" }))).toBeNull();
  });
});

describe("the calls of a preview shop's pages", () => {
  it("reach the route that keeps nothing", () => {
    expect(rewrittenTo(open("preview-t2-volt.localhost:3001", "/api/checkout/orders", { method: "POST" }))).toBe("/api/look-shop/checkout/orders");
  });

  it("do so in path mode too, where only the page's address names the shop", () => {
    const referer = "https://localhost:3001/s/preview-t2-volt/checkout";
    expect(rewrittenTo(open("localhost:3001", "/api/checkout/orders", { method: "POST", headers: { referer } }))).toBe("/api/look-shop/checkout/orders");
  });

  it("a real shop's calls go where they always went", () => {
    expect(rewrittenTo(open("shop.localhost:3001", "/api/checkout/orders", { method: "POST" }))).toBeNull();
  });
});

describe("the pages of a preview shop", () => {
  it.each([
    ["preview-t2-volt.localhost:3001", "/"],
    ["localhost:3001", "/s/preview-t2-volt/products"],
  ])("track nobody and stay out of search: %s%s", (host, path) => {
    const res = open(host, path);
    expect(res.headers.get("x-middleware-request-x-sb-quiet")).toBe("1");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it.each([
    ["try-zahraa.localhost:3001", "/"],
    ["localhost:3001", "/s/try-zahraa/products"],
  ])("a shop in a look being tried on stays out of search too: %s%s", (host, path) => {
    expect(open(host, path).headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("a real shop's pages are counted and found as before", () => {
    const res = open("shop.localhost:3001", "/");
    expect(res.headers.get("x-middleware-request-x-sb-quiet")).toBe("0");
    expect(res.headers.get("x-robots-tag")).toBeNull();
  });
});
