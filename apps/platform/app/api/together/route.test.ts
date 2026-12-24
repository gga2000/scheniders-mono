import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const H = vi.hoisted(() => ({ prime: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" } }));
vi.mock("@/lib/job-monitor", () => ({ withFailureReport: (_job: string, handler: unknown) => handler }));
vi.mock("@/app/api/prime/connection/route", () => ({ GET: H.prime }));
vi.mock("@/app/api/reads/route", () => ({ GET: vi.fn() }));
vi.mock("@/app/api/settings/auto-send/status/route", () => ({ GET: vi.fn() }));
vi.mock("@/app/api/settings/meta-ads/route", () => ({ GET: vi.fn() }));
vi.mock("@/app/api/support/route", () => ({ GET: vi.fn() }));

import { POST } from "./route";

const network = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>();
vi.stubGlobal("fetch", network);

const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
const USER = jwt({ sub: "u" });
const post = (reads: unknown, token: string | null = USER) => POST(new NextRequest("https://app.test/api/together", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: JSON.stringify({ reads }),
}));
const read = (path: string, method = "GET", extra: object = {}) => ({ method, path, headers: {}, ...extra });
const lines = async (response: Response) => (await response.text()).trim().split("\n").map((text) => JSON.parse(text)).sort((a, b) => a.i - b.i);

beforeEach(() => {
    network.mockReset();
    H.prime.mockReset();
});

describe("POST /api/together", () => {
    it("asks the database as the caller and answers each read", async () => {
        network.mockImplementation(async (url) => new Response(JSON.stringify([url.pathname]), { status: 206, headers: { "content-range": "0-0/5", "set-cookie": "a=b" } }));
        H.prime.mockImplementation(async (request: NextRequest) => Response.json({ who: request.headers.get("authorization") }));
        const response = await post([read("/rest/v1/orders?select=id", "GET", { headers: { range: "0-9" } }), read("/api/prime/connection")]);
        const [orders, prime] = await lines(response);
        expect(orders).toEqual({ i: 0, status: 206, headers: { "content-range": "0-0/5", "content-type": "text/plain;charset=UTF-8" }, body: '["/rest/v1/orders"]' });
        expect(JSON.parse(prime.body)).toEqual({ who: `Bearer ${USER}` });
        expect(network.mock.calls[0][0].href).toBe("https://x.supabase.co/rest/v1/orders?select=id");
        expect(network.mock.calls[0][1].headers).toEqual({ range: "0-9", apikey: "anon", authorization: `Bearer ${USER}` });
        expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    it("a read that fails leaves the others alone", async () => {
        network.mockRejectedValueOnce(new Error("reset")).mockResolvedValueOnce(new Response("[]"));
        const answers = await lines(await post([read("/rest/v1/orders"), read("/rest/v1/products")]));
        expect(answers.map((a) => a.status)).toEqual([504, 200]);
    });

    it.each([
        ["a write to a table", read("/rest/v1/orders", "POST", { body: "{}" })],
        ["a database function that changes something", read("/rest/v1/rpc/till_create_sale", "POST", { body: "{}" })],
        ["a function asked for by GET", read("/rest/v1/rpc/till_create_sale")],
        ["sign-in", read("/auth/v1/user")],
        ["another host", read("//evil.test/rest/v1/orders")],
        ["a path that climbs out", read("/rest/v1/../../auth/v1/user")],
        ["one of our own routes that is not on the list", read("/api/orders")],
        ["a header that is not a read's", read("/rest/v1/orders", "GET", { headers: { apikey: "other" } })],
    ])("refuses %s", async (_what, bad) => {
        expect((await post([bad])).status).toBe(400);
        expect(network).not.toHaveBeenCalled();
    });

    it("refuses a caller without a sign-in, or with the Claude connector's", async () => {
        expect((await post([read("/rest/v1/orders")], null)).status).toBe(401);
        expect((await post([read("/rest/v1/orders")], jwt({ sub: "u", client_id: "c" }))).status).toBe(401);
        expect(network).not.toHaveBeenCalled();
    });
});
