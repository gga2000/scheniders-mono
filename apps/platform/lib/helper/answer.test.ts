// @vitest-environment node
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "@/lib/mcp/__fixtures__/fake-db";
import type { McpCaller } from "@/lib/mcp/caller";
import type { HelperEvent } from "./protocol";

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
const at = vi.hoisted(() => ({ url: "" }));
vi.mock("@/lib/env", async (original) => {
    const real = await original<typeof import("@/lib/env")>();
    return {
        ...real,
        env: { ...real.env, SUPABASE_SERVICE_ROLE_KEY: "test-service-key" },
        providerBaseUrls: { ...real.providerBaseUrls, get ANTHROPIC_API_BASE_URL() { return at.url; } },
    };
});
const can = vi.fn();
vi.mock("@/lib/auth/member-has-permission", () => ({ memberHasPermission: (_m: unknown, p: string) => Promise.resolve(can(p)) }));

import { answerQuestion } from "./answer";
import { HELPER_MODEL } from "./model";

/**
 * The whole loop against a stand-in for Claude's API that streams the way the
 * real one does, so what we send and how we read the answer are both checked.
 */
type Turn = { stop: string; blocks: ({ text: string } | { tool: string; input: unknown })[] };
let turns: Turn[] = [];
type Sent = {
    model: string;
    tools: { name: string }[];
    messages: { role: string; content: string | { type: string; content?: string; is_error?: boolean }[] }[];
};
let sent: Sent[] = [];
let server: Server;

beforeAll(async () => {
    server = createServer((req, res) => {
        let body = "";
        req.on("data", (d: Buffer) => (body += d.toString()));
        req.on("end", () => {
            sent.push(JSON.parse(body));
            const turn = turns.shift();
            if (!turn) {
                res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "no turn" } }));
                return;
            }
            res.writeHead(200, { "content-type": "text/event-stream" });
            const say = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
            say("message_start", {
                message: { id: "m", type: "message", role: "assistant", model: HELPER_MODEL, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1, cache_read_input_tokens: 2000 } },
            });
            turn.blocks.forEach((block, index) => {
                if ("text" in block) {
                    say("content_block_start", { index, content_block: { type: "text", text: "" } });
                    say("content_block_delta", { index, delta: { type: "text_delta", text: block.text } });
                } else {
                    say("content_block_start", { index, content_block: { type: "tool_use", id: `t${index}`, name: block.tool, input: {} } });
                    say("content_block_delta", { index, delta: { type: "input_json_delta", partial_json: JSON.stringify(block.input) } });
                }
                say("content_block_stop", { index });
            });
            say("message_delta", { delta: { stop_reason: turn.stop, stop_sequence: null }, usage: { output_tokens: 50 } });
            say("message_stop", {});
            res.end();
        });
    });
    await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
    at.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise((done) => server.close(done)));

const P1 = "11111111-1111-4111-8111-111111111111";
const order = (id: string, over: Record<string, unknown> = {}) => ({
    id, order_id: `42612${id}`, tenant_id: "shop-a", status: "delivered", price: 30000, city: "بغداد", items: [{ name: "Envoy", quantity: 1 }],
    is_return: false, is_test: false, deleted_at: null, customer_name: "احمد 07701234567", rejection_reason: null, created_at: "2026-12-24T08:00:00Z", ...over,
});
let world: ReturnType<typeof fakeDb>;
let searched: unknown[];

async function ask(question: string, role = "admin", history: { from: "me" | "helper"; text: string }[] = []) {
    const events: HelperEvent[] = [];
    const caller = { userId: "u1", email: null, displayName: "A", tenantId: "shop-a", role, clientId: "fermi-helper", db: world.db, token: "t", appUrl: "", billingLocked: false } as unknown as McpCaller;
    const result = await answerQuestion({ apiKey: "k", caller, ask: { question, history, playApp: false }, signal: new AbortController().signal, emit: (e) => events.push(e) });
    return { events, result, cards: events.flatMap((e) => (e.type === "card" ? [e.card] : [])) };
}
const toolNames = () => sent[0].tools.map((t) => t.name);
const lastResult = () => {
    const content = sent.at(-1)?.messages.at(-1)?.content;
    return Array.isArray(content) ? content[0] : undefined;
};

beforeEach(() => {
    vi.clearAllMocks();
    sent = [];
    turns = [];
    searched = [];
    can.mockReturnValue(true);
    world = fakeDb({
        orders: [order("1"), order("2", { status: "rejected", rejection_reason: "اتصل 07801234567" }), order("3", { tenant_id: "shop-b" })],
        products: [{ id: P1, tenant_id: "shop-a", name: "Envoy", sku: "E", price: 30000, website_price: null, compare_at_price: null, stock_quantity: 4, is_archived: false, sell_unit: null }],
        product_variants: [],
    });
});

describe("one question", () => {
    it("looks up, answers and counts what it cost", async () => {
        turns = [
            { stop: "tool_use", blocks: [{ tool: "shop_numbers", input: { from: "2026-12-01", to: "2026-12-05" } }] },
            { stop: "end_turn", blocks: [{ text: "عندك 2 طلب." }] },
        ];
        const { events, result, cards } = await ask("شلون الشغل؟");
        expect(events.at(-1)).toEqual({ type: "text", text: "عندك 2 طلب." });
        expect(cards[0]).toMatchObject({ kind: "numbers", now: { orders: 2, delivered: 1, rejected: 1, rate: 50, revenue: 30000 } });
        expect(result).toEqual({ outcome: "answered", tools: ["shop_numbers"], tokens: { input: 200, output: 100, cacheWrite: 0, cacheRead: 4000 } });
        expect(sent[0].model).toBe("claude-sonnet-5-6");
    });

    it("sends no phone number out, and still finds the order by it", async () => {
        const rpc = vi.fn(() => ({ select: () => Promise.resolve({ data: [order("1")], error: null }) }));
        world.db.rpc = ((name: string, args: unknown) => (searched.push([name, args]), rpc())) as unknown as typeof world.db.rpc;
        turns = [
            { stop: "tool_use", blocks: [{ tool: "find_orders", input: { query: "[phone-1]" } }] },
            { stop: "end_turn", blocks: [{ text: "لقيته" }] },
        ];
        await ask("وين طلب 07701234567", "admin", [{ from: "me", text: "رقمه 07701234567" }, { from: "helper", text: "زين" }]);
        expect(searched).toEqual([["search_orders_v2", expect.objectContaining({ p_tenant_id: "shop-a", p_term: "07701234567" })]]);
        const everything = JSON.stringify(sent);
        expect(everything).not.toMatch(/0?77\d{8}|0?78\d{8}/);
        expect(everything).toContain("[phone-1]");
    });

    it("gives people without money rights no money tool and no revenue", async () => {
        turns = [
            { stop: "tool_use", blocks: [{ tool: "shop_numbers", input: { from: "2026-12-01", to: "2026-12-05" } }] },
            { stop: "end_turn", blocks: [{ text: "تمام" }] },
        ];
        const { cards } = await ask("شكد مبيعاتي؟", "employee");
        expect(toolNames()).toEqual(["shop_numbers", "find_orders", "waiting_now", "stock", "how_to", "propose_stock", "propose_price"]);
        expect(JSON.stringify(cards)).not.toContain("revenue");
        expect(lastResult()?.content).not.toMatch(/IQD|30,000/);
        expect(lastResult()?.content).toContain("may not see revenue");
    });

    it("refuses a tool the person was not given, even if the model asks for it", async () => {
        turns = [
            { stop: "tool_use", blocks: [{ tool: "profit_report", input: {} }] },
            { stop: "end_turn", blocks: [{ text: "ما اكدر" }] },
        ];
        await ask("شكد ربحي؟", "employee");
        expect(lastResult()).toMatchObject({ is_error: true, content: "There is no such tool." });
    });

    it("gives people who may not edit products no change cards", async () => {
        can.mockReturnValue(false);
        turns = [{ stop: "end_turn", blocks: [{ text: "هلا" }] }];
        await ask("هلا");
        expect(toolNames().filter((name) => name.startsWith("propose_"))).toEqual([]);
        expect(toolNames()).toContain("profit_report");
    });

    it("draws a change card and changes nothing", async () => {
        turns = [
            { stop: "tool_use", blocks: [{ tool: "propose_price", input: { product: "Envoy", price: 29000 } }] },
            { stop: "end_turn", blocks: [{ text: "جهزتها" }] },
        ];
        const { cards } = await ask("خلي Envoy بـ 29000");
        expect(cards[0]).toMatchObject({ kind: "change", change: { kind: "price", from: 30000, to: 29000 } });
        expect(world.calls.filter((c) => c.op !== "select")).toEqual([]);
        // The signed token is for the screen; the model never sees it.
        const card = cards[0];
        if (card.kind !== "change") throw new Error("no card");
        expect(JSON.stringify(sent)).not.toContain(card.token);
    });

    it("runs no tool from an answer that was cut short", async () => {
        turns = [{ stop: "max_tokens", blocks: [{ tool: "propose_price", input: { product: "Envoy", price: 29 } }] }];
        const { cards, events, result } = await ask("خلي Envoy بـ 29000");
        expect(cards).toEqual([]);
        expect(events).toEqual([{ type: "error", error: "failed" }]);
        expect(result.outcome).toBe("failed");
    });

    it("stops after a few rounds instead of looping", async () => {
        turns = Array.from({ length: 20 }, () => ({ stop: "tool_use", blocks: [{ tool: "how_to", input: { topic: "طباعة" } }] }));
        expect((await ask("؟")).result.outcome).toBe("failed");
        expect(sent).toHaveLength(6);
    });

    it("says so when Claude declines or is down", async () => {
        turns = [{ stop: "refusal", blocks: [] }];
        expect((await ask("؟")).result.outcome).toBe("declined");
        expect((await ask("؟")).events).toEqual([{ type: "error", error: "failed" }]);
    });

    it("starts the conversation with the person's line", async () => {
        turns = [{ stop: "end_turn", blocks: [{ text: "هلا" }] }];
        await ask("هلا", "admin", [{ from: "helper", text: "جواب قديم" }, { from: "me", text: "زين" }, { from: "helper", text: "هلا" }]);
        expect(sent[0].messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    });
});
