// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const caller = vi.hoisted(() => ({ require: vi.fn() }));
const db = vi.hoisted(() => ({ rpc: vi.fn() }));
const budget = vi.hoisted(() => ({ spend: vi.fn() }));
vi.mock("@/lib/auth/require-metered-caller", () => ({ requireMeteredCaller: caller.require }));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServerClientWithToken: () => ({ rpc: db.rpc }) }));
vi.mock("@/lib/gemini-budget", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/gemini-budget")>()), spendGeminiCall: budget.spend }));
vi.mock("@/lib/wholesale/read-bill", () => ({ readBill: vi.fn() }));

import type { HeardBill } from "@/lib/wholesale/heard-bill";
import { readBill } from "@/lib/wholesale/read-bill";
import { aGood, SETTINGS } from "@/lib/wholesale/test-rows";
import { POST } from "./route";

const TICKET = { store: "t1" };
const HEARD: HeardBill = { supplier: "Golden Souk", no: "", day: null, currency: "usd", total: 10, lines: [{ key: "a", name: "Weaver", sure: true, pieces: 1, unit: 10, adds: true }] };
const PDF = new TextEncoder().encode("%PDF-1.7 a bill");

function send(file: File | null, headers: Record<string, string> = {}) {
    const form = new FormData();
    if (file) form.set("bill", file);
    return POST(new Request("http://x/api/wholesale/read-bill", { method: "POST", headers: { Authorization: "Bearer tok", ...headers }, body: form }) as never);
}
const pdf = (bytes: Uint8Array<ArrayBuffer> = PDF) => new File([bytes], "bill.pdf", { type: "application/pdf" });
const photo = (type = "image/jpeg") => new File([new Uint8Array(32)], "bill.jpg", { type });

beforeEach(() => {
    vi.clearAllMocks();
    caller.require.mockResolvedValue({ ok: true, tenantId: "t1", newTrial: false });
    db.rpc.mockResolvedValue({ data: { items: [aGood("a")], settings: SETTINGS }, error: null });
    budget.spend.mockResolvedValue({ ok: true, ticket: TICKET });
    vi.mocked(readBill).mockResolvedValue(HEARD);
});

describe("POST /api/wholesale/read-bill", () => {
    it("asks for the right to change the shop's money, in its own bucket, before reading anything", async () => {
        caller.require.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) });
        expect((await send(photo())).status).toBe(403);
        expect(caller.require).toHaveBeenCalledWith(expect.anything(), { bucket: "wholesale-read-bill", limit: 30, windowSeconds: 86_400, permission: "system.financials.edit", halfForNewTrialStores: true });
        expect(db.rpc).not.toHaveBeenCalled();
    });

    it("reads a photo and a PDF against the caller's own goods", async () => {
        for (const [file, mimeType] of [[photo(), "image/jpeg"], [pdf(), "application/pdf"]] as const) {
            const res = await send(file);
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true, data: HEARD });
            expect(vi.mocked(readBill).mock.lastCall).toMatchObject([TICKET, { mimeType }, [{ key: "a" }]]);
        }
        expect(db.rpc).toHaveBeenCalledWith("wholesale_goods", { p_tenant_id: "t1" });
    });

    it("pays for nothing it cannot use, and nothing for a shop without wholesale", async () => {
        expect((await send(null)).status).toBe(400);
        expect((await send(photo("text/html"))).status).toBe(415);
        expect((await send(pdf(new TextEncoder().encode("<html>")))).status).toBe(415);
        expect((await send(pdf(new Uint8Array(4 * 1024 * 1024 + 1)))).status).toBe(413);
        expect((await send(photo(), { "content-length": String(50 * 1024 * 1024) })).status).toBe(413);
        db.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "wholesale is off" } });
        expect((await send(photo())).status).toBe(403);
        expect(budget.spend).not.toHaveBeenCalled();
    });

    it("passes on the daily limit, and 502s without the upstream detail", async () => {
        budget.spend.mockResolvedValueOnce({ ok: false, code: "gemini_store_day", resetAt: null });
        expect((await send(photo())).status).toBe(429);
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        vi.mocked(readBill).mockRejectedValueOnce(new Error("GEMINI_API_KEY is not configured"));
        const res = await send(photo());
        expect(res.status).toBe(502);
        expect(JSON.stringify(await res.json())).not.toContain("GEMINI");
        logged.mockRestore();
    });
});
