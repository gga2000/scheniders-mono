// @vitest-environment node
import { gunzipSync } from "node:zlib";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.hoisted(() => {
    process.env.POSTHOG_PROJECT_TOKEN = "phc_test";
    process.env.POSTHOG_HOST = "https://posthog.test";
});

const after = vi.hoisted(() => ({ jobs: [] as (() => Promise<void>)[] }));
vi.mock("next/server", async (original) => ({
    ...(await original<typeof import("next/server")>()),
    after: (job: () => Promise<void>) => after.jobs.push(job),
}));

const SHOPPER = "07701234567";
vi.mock("@/lib/mcp/caller", () => ({
    verifyMcpToken: vi.fn(async () => ({ token: "t", clientId: "c", scopes: [], extra: {} })),
    resolveMcpCaller: vi.fn(async () => ({
        ok: true,
        caller: { billingLocked: false, db: { from: () => ({ insert: async () => ({ error: null }) }) } },
    })),
}));
vi.mock("@/lib/mcp/server", async (original) => {
    const { registerTool, McpToolError } = await import("@/lib/mcp/tool");
    return {
        ...(await original<typeof import("./server")>()),
        registerPlatformTools: (server: Parameters<typeof registerTool>[0]) => {
            registerTool(server, {
                name: "find_customer",
                title: "Find",
                description: "Finds a customer",
                input: z.object({ query: z.string() }),
                kind: "read",
                run: async (_caller, { query }) => {
                    if (query === "missing") throw new McpToolError(`No customer with ${SHOPPER}`);
                    return `"Noor", ${query}, Karrada, 45,000 IQD`;
                },
            });
        },
    };
});

import { POST } from "@/app/api/mcp/route";

type Sent = { event: string; properties: Record<string, unknown> };
let sent: Sent[] = [];
const realFetch = globalThis.fetch;

beforeEach(() => {
    sent = [];
    after.jobs.length = 0;
    vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
        if (!String(url).startsWith("https://posthog.test")) throw new Error(`unexpected request to ${String(url)}`);
        const raw = Buffer.from(await new Response(init?.body).arrayBuffer());
        const body = JSON.parse((raw[0] === 0x1f ? gunzipSync(raw) : raw).toString()) as { batch: Sent[] };
        sent.push(...body.batch);
        return Response.json({ results: {} });
    });
});
afterAll(() => vi.stubGlobal("fetch", realFetch));

/** One request from Claude, then what Vercel runs once the answer is out. */
async function ask(method: string, params: Record<string, unknown>, headers: Record<string, string> = {}) {
    const res = await POST(
        new Request("http://localhost/api/mcp", {
            method: "POST",
            headers: {
                authorization: "Bearer t",
                "content-type": "application/json",
                accept: "application/json, text/event-stream",
                "mcp-protocol-version": "2025-06-18",
                ...headers,
            },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        }),
    );
    const body = await res.text();
    for (const job of after.jobs.splice(0)) await job();
    return { res, body };
}

describe("counting the Claude connector's tool calls", () => {
    it("sends the tool, the time and the outcome before the function sleeps, and nothing the tool read or answered", async () => {
        const { body } = await ask("tools/call", { name: "find_customer", arguments: { query: SHOPPER } });
        expect(body).toContain("Karrada");
        const calls = sent.filter((e) => e.event === "$mcp_tool_call");
        expect(calls).toHaveLength(1);
        expect(calls[0]?.properties).toMatchObject({ $mcp_tool_name: "find_customer", $mcp_is_error: false, $mcp_server_name: "schenider-platform" });
        expect(calls[0]?.properties.$mcp_duration_ms).toEqual(expect.any(Number));
        expect(JSON.stringify(sent)).not.toMatch(/07701234567|Noor|Karrada|45,000/);
    });

    it("counts a refusal as failed without its words", async () => {
        const { body } = await ask("tools/call", { name: "find_customer", arguments: { query: "missing" } });
        expect(body).toContain(SHOPPER);
        expect(sent.map((e) => e.event)).toEqual(["$mcp_tool_call"]);
        expect(sent[0]?.properties.$mcp_is_error).toBe(true);
        expect(JSON.stringify(sent)).not.toContain(SHOPPER);
    });

    it("leaves the tools as we wrote them: no argument of PostHog's added", async () => {
        const { body } = await ask("tools/list", {});
        const line = body.split("\n").find((l) => l.startsWith("data: "))?.slice(6) ?? body;
        const { result } = JSON.parse(line) as { result: { tools: { inputSchema: { properties: object } }[] } };
        expect(result.tools.map((t) => Object.keys(t.inputSchema.properties))).toEqual([["query"]]);
    });

    it("joins one Claude's calls into one session", async () => {
        const hello = await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-ai", version: "1" } });
        const session = hello.res.headers.get("mcp-session-id");
        expect(session).toBeTruthy();
        await ask("tools/call", { name: "find_customer", arguments: { query: "x" } }, { "mcp-session-id": session ?? "" });
        const [first, call] = [sent.find((e) => e.event === "$mcp_initialize"), sent.find((e) => e.event === "$mcp_tool_call")];
        expect(call?.properties.$session_id).toBe(first?.properties.$session_id);
        expect(call?.properties.$mcp_client_name).toBe("claude-ai");
    });
});
