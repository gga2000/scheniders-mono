/**
 * What a visitor's request carries to the store's code on their first visit.
 *
 * A page sees the cookies the proxy's answer sets (Next adds them to what
 * `cookies()` reads there). A route handler sees only the request, so a
 * creator's link (/o/<code>) had no visitor key for anyone new to the store
 * and never counted them.
 */

import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const STORES = [
  { where: "its own address", host: "shop.localhost:3001", base: "" },
  { where: "a path on the root", host: "localhost:3001", base: "/s/shop" },
];

function open(host: string, path: string, sent: Record<string, string> = {}) {
  const res = proxy(new NextRequest(new URL(`https://${host}${path}`), { headers: { host, ...sent } }));
  const forwarded = new NextRequest("https://store.example", { headers: { cookie: res.headers.get("x-middleware-request-cookie") ?? "" } });
  return { res, seen: (name: string) => forwarded.cookies.get(name)?.value, firstVisit: res.headers.get("x-middleware-request-x-sb-first-visit") };
}

describe.each(STORES)("a store on $where", ({ host, base }) => {
  it("gives a new visitor's own request the key its answer sets", () => {
    const { res, seen, firstVisit } = open(host, `${base}/o/SARA`);
    expect(seen("sb_vid")).toMatch(UUID);
    expect(res.cookies.get("sb_vid")?.value).toBe(seen("sb_vid"));
    expect(res.cookies.get("sb_vid")).toMatchObject({ httpOnly: true, path: "/", sameSite: "lax" });
    expect(firstVisit).toBe("1");
  });

  it("gives Meta's cookies to the same request too", () => {
    const { res, seen } = open(host, `${base}/o/SARA?fbclid=IwAR2x7Qp0Zr9TnV4kLmW8`);
    expect(seen("_fbc")).toContain("IwAR2x7Qp0Zr9TnV4kLmW8");
    expect(res.cookies.get("_fbc")?.value).toBe(seen("_fbc"));
    expect(res.cookies.get("_fbp")?.value).toBe(seen("_fbp"));
  });

  it("leaves a known visitor's cookies as they came", () => {
    const cookie = "sb_vid=a1b2c3d4-e5f6-4789-ab12-cd34ef567890; sb_first=1766600000000; _fbp=fb.1.1.1; sb_key=t.SARA";
    const { res, firstVisit } = open(host, `${base}/o/SARA`, { cookie, "x-sb-first-visit": "1" });
    expect(res.headers.get("x-middleware-request-cookie")).toBe(cookie);
    expect(res.cookies.get("sb_vid")).toBeUndefined();
    expect(firstVisit).toBe("0");
  });
});
