// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const caller = vi.hoisted(() => ({ require: vi.fn() }));
const db = vi.hoisted(() => ({ rpc: vi.fn(), tokens: [] as string[] }));
const budget = vi.hoisted(() => ({ spend: vi.fn() }));
vi.mock("@/lib/auth/require-metered-caller", () => ({ requireMeteredCaller: caller.require }));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServerClientWithToken: (token: string) => { db.tokens.push(token); return { rpc: db.rpc }; } }));
vi.mock("@/lib/gemini-budget", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/gemini-budget")>()), spendGeminiCall: budget.spend }));
vi.mock("@/lib/voice/recording-length", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/voice/recording-length")>()), recordingLength: vi.fn(async () => ({ seconds: 3, statedSeconds: 3 })) }));
vi.mock("@/lib/wholesale/read-list", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/wholesale/read-list")>()), readList: vi.fn() }));

import { recordingLength } from "@/lib/voice/recording-length";
import type { HeardList } from "@/lib/wholesale/heard-list";
import { readList } from "@/lib/wholesale/read-list";
import { aGood, SETTINGS } from "@/lib/wholesale/test-rows";
import { POST } from "./route";

const TICKET = { store: "t1" };
const HEARD: HeardList = { shop: "", lines: [{ key: "a", said: "درزن ويفر", count: 1, unit: "dozen", sure: true }] };
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

function send(fields: Record<string, string | File>, headers: Record<string, string> = {}) {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    return POST(new Request("http://x/api/wholesale/read-list", { method: "POST", headers: { Authorization: "Bearer tok", ...headers }, body: form }) as never);
}
const voice = (bytes: Uint8Array<ArrayBuffer> = WEBM) => ({ audio: new File([bytes], "list", { type: "audio/webm" }) });
const photo = (type = "image/jpeg") => ({ image: new File([new Uint8Array(32)], "list.jpg", { type }) });

beforeEach(() => {
    vi.clearAllMocks();
    db.tokens = [];
    caller.require.mockResolvedValue({ ok: true, tenantId: "t1", newTrial: false });
    db.rpc.mockResolvedValue({ data: { items: [aGood("a")], settings: SETTINGS }, error: null });
    budget.spend.mockResolvedValue({ ok: true, ticket: TICKET });
    vi.mocked(readList).mockResolvedValue(HEARD);
});

describe("POST /api/wholesale/read-list", () => {
    it("asks for the right to change the shop's money, in its own bucket, before reading anything", async () => {
        caller.require.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) });
        expect((await send({ message: "درزن ويفر" })).status).toBe(403);
        expect(caller.require).toHaveBeenCalledWith(expect.anything(), { bucket: "wholesale-read-list", limit: 100, windowSeconds: 86_400, permission: "system.financials.edit", halfForNewTrialStores: true });
        expect(db.rpc).not.toHaveBeenCalled();
        expect(readList).not.toHaveBeenCalled();
    });

    it("reads a message, a photo and a recording against the caller's own goods, read with the caller's own token", async () => {
        for (const [fields, source] of [
            [{ message: "  درزن ويفر " }, { kind: "message", text: "درزن ويفر" }],
            [photo(), { kind: "photo", mimeType: "image/jpeg" }],
            [voice(), { kind: "voice", mimeType: "audio/webm" }],
        ] as const) {
            const res = await send({ ...fields });
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true, data: HEARD });
            expect(vi.mocked(readList).mock.lastCall).toMatchObject([TICKET, source, [{ key: "a" }]]);
        }
        expect(db.rpc).toHaveBeenCalledWith("wholesale_goods", { p_tenant_id: "t1" });
        expect(new Set(db.tokens)).toEqual(new Set(["tok"]));
    });

    it("refuses a shop without wholesale, before paying", async () => {
        db.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "wholesale is off" } });
        expect((await send({ message: "درزن ويفر" })).status).toBe(403);
        expect(budget.spend).not.toHaveBeenCalled();
    });

    it("pays for nothing it cannot use: empty, too long, not a recording, not a picture", async () => {
        expect((await send({})).status).toBe(400);
        expect((await send({ message: "   " })).status).toBe(400);
        expect((await send({ message: "و".repeat(4_001) })).status).toBe(413);
        expect((await send(voice(new Uint8Array(16).fill(0x41)))).status).toBe(415);
        expect((await send(photo("application/pdf"))).status).toBeGreaterThanOrEqual(400);
        vi.mocked(recordingLength).mockResolvedValueOnce({ seconds: 400, statedSeconds: 400 });
        expect((await send(voice())).status).toBe(413);
        expect(budget.spend).not.toHaveBeenCalled();
    });

    it("413s a body declared too large before counting it", async () => {
        expect((await send({ message: "درزن" }, { "content-length": String(50 * 1024 * 1024) })).status).toBe(413);
        expect(caller.require).not.toHaveBeenCalled();
    });

    it("passes on the daily limit of the store or of Fermi", async () => {
        budget.spend.mockResolvedValue({ ok: false, code: "gemini_store_day", resetAt: null });
        const res = await send({ message: "درزن ويفر" });
        expect(res.status).toBe(429);
        expect(await res.json()).toMatchObject({ code: "gemini_store_day" });
        expect(readList).not.toHaveBeenCalled();
    });

    it("502s without the upstream detail when the reading or the goods fail", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        vi.mocked(readList).mockRejectedValueOnce(new Error("GEMINI_API_KEY is not configured"));
        const res = await send({ message: "درزن ويفر" });
        expect(res.status).toBe(502);
        expect(JSON.stringify(await res.json())).not.toContain("GEMINI");
        db.rpc.mockResolvedValueOnce({ data: null, error: { code: "57014", message: "timeout" } });
        expect((await send({ message: "درزن ويفر" })).status).toBe(502);
        logged.mockRestore();
    });
});
