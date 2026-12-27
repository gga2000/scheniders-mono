// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const caller = vi.hoisted(() => ({ require: vi.fn() }));
const gemini = vi.hoisted(() => ({ spend: vi.fn(), read: vi.fn() }));
vi.mock("@/lib/auth/require-metered-caller", () => ({ requireMeteredCaller: caller.require }));
vi.mock("@/lib/gemini-budget", () => ({
    spendGeminiCall: gemini.spend,
    geminiRefusalResponse: () => NextResponse.json({ code: "gemini_store_day" }, { status: 429 }),
}));
vi.mock("@/lib/orders/caller-catalogue", () => ({ callerCatalogue: async () => [{ label: "عطر الورد" }, { label: "عود ملكي" }] }));
vi.mock("@/lib/orders/order-from-message", () => ({ MESSAGE_PRODUCTS: "منتجات بالرسالة:", extractOrderFromMessage: gemini.read }));

import { POST } from "./route";

const READ = { customer_name: "زينب", phone: "07701234567", secondary_phone: "", city: "بغداد", address: "", notes: "", internal_notes: "", payment: "", delivery: "", source: "", items: [{ ref: 1, quantity: 1 }, { ref: 2, quantity: null }] };
const post = (body: unknown) => POST(new Request("http://x/api/orders/analyze-message", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }) as never);

beforeEach(() => {
    vi.clearAllMocks();
    caller.require.mockResolvedValue({ ok: true, tenantId: "t1", newTrial: false });
    gemini.spend.mockResolvedValue({ ok: true, ticket: "ticket" });
    gemini.read.mockResolvedValue(READ);
});

describe("POST /api/orders/analyze-message", () => {
    it("shares the voice order's daily meter and its permission", async () => {
        await post({ message: "طلب" });
        expect(caller.require).toHaveBeenCalledWith(expect.anything(), { bucket: "analyze-voice", limit: 100, windowSeconds: 86_400, permission: "orders.create", halfForNewTrialStores: true });
    });

    it("refuses a caller the meter refuses, before anything is spent", async () => {
        caller.require.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) });
        expect((await post({ message: "طلب" })).status).toBe(403);
        expect(gemini.spend).not.toHaveBeenCalled();
    });

    it("spends nothing on an empty, too long or malformed message", async () => {
        for (const body of [{ message: "  " }, { message: "ا".repeat(4_001) }, {}, "not json"]) expect((await post(body)).status).toBe(400);
        expect(gemini.spend).not.toHaveBeenCalled();
    });

    it("reads with the shop's own products and numbers the answer on the browser's list", async () => {
        const res = await post({ message: " أريد عطر الورد ", catalogue: ["عود ملكي قديم", "عطر الورد"] });
        expect(gemini.read).toHaveBeenCalledWith("ticket", "أريد عطر الورد", ["عطر الورد", "عود ملكي"]);
        expect((await res.json()).data).toMatchObject({ items: [{ ref: 2, quantity: 1 }], notes: "منتجات بالرسالة: عود ملكي" });
    });

    it("says no more than failed when the read fails, and passes on a spent budget", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        gemini.read.mockRejectedValueOnce(new Error("model gemini-x, key ..."));
        const failed = await post({ message: "طلب" });
        expect(failed.status).toBe(502);
        expect(await failed.json()).toEqual({ error: "Failed to read the message" });
        gemini.spend.mockResolvedValueOnce({ ok: false });
        expect((await post({ message: "طلب" })).status).toBe(429);
    });
});
