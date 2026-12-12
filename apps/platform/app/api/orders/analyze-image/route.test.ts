// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { OrderRead } from "@/lib/orders/order-read";

/**
 * The caller's database client: the permission check (rpc) and the store's
 * products (from), answered from `db` and recorded, with the token each
 * client was made with.
 */
const db = vi.hoisted(() => ({
    allowed: true,
    tokens: [] as string[],
    steps: [] as unknown[][],
    products: [] as unknown[],
    error: null as { message: string } | null,
}));
// consume_ai_budget, behind the real lib/gemini-budget.
const budget = vi.hoisted(() => ({ answer: vi.fn() }));
// take_screenshot_read / give_back_screenshot_read, behind the real lib/plan-allowance.
const allowance = vi.hoisted(() => ({ answer: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: vi.fn(),
    createSupabaseServerClientWithToken: (token: string) => {
        db.tokens.push(token);
        const query = {
            select: (columns: string) => (db.steps.push(["select", columns]), query),
            eq: (column: string, value: unknown) => (db.steps.push(["eq", column, value]), query),
            not: (column: string, operator: string, value: unknown) => (db.steps.push(["not", column, operator, value]), query),
            order: (column: string) => (db.steps.push(["order", column]), query),
            limit: async (count: number) => (db.steps.push(["limit", count]), { data: db.products, error: db.error }),
        };
        return {
            rpc: async () => ({ data: db.allowed, error: null }),
            from: (table: string) => (db.steps.push(["from", table]), query),
        };
    },
    createSupabaseServiceClient: () => ({
        rpc: (name: string, args: Record<string, unknown>) =>
            name.endsWith("screenshot_read")
                ? Promise.resolve(allowance.answer(name, args))
                : { single: async () => budget.answer(name, args) },
    }),
}));
vi.mock("@/lib/auth/resolve-active-tenant", () => ({
    resolveActiveTenant: vi.fn(async () => ({ ok: true, tenantId: "t1", role: "employee", platformAdmin: false })),
}));
const store = vi.hoisted(() => ({ newTrial: false }));
vi.mock("@/lib/auth/new-trial-store", () => ({
    readNewTrialStore: vi.fn(async () => ({ ok: true, newTrial: store.newTrial })),
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: vi.fn(async () => ({ allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0 })),
    rateLimitHeaders: () => ({}),
}));
vi.mock("@/lib/gemini-order-extractor", () => ({
    extractOrderFromImage: vi.fn(),
}));

import { POST } from "./route";
import { verifyAccessToken } from "@/lib/supabase-server";
import { resolveActiveTenant } from "@/lib/auth/resolve-active-tenant";
import { consumeRateLimit } from "@/lib/rate-limit";
import { extractOrderFromImage } from "@/lib/gemini-order-extractor";
import { GeminiTicket } from "@/lib/gemini-budget";
import { ORDER_CATALOGUE_MAX_LINES } from "@/lib/orders/order-catalogue";
import { ScreenshotOrderSchema, type ScreenshotOrder } from "@/lib/orders/screenshot-order";

const IN_15_MINUTES = () => new Date(Date.now() + 900_000).toISOString();

function req(auth = "Bearer tok", extra: Record<string, string> = {}): Request {
    const form = new FormData();
    form.set("image", new File([new Uint8Array([0xff, 0xd8, 0xff])], "a.jpg", { type: "image/jpeg" }));
    for (const [key, value] of Object.entries(extra)) form.set(key, value);
    const headers: Record<string, string> = {};
    if (auth) headers.Authorization = auth;
    return new Request("http://x/api/orders/analyze-image", { method: "POST", headers, body: form });
}

/** The test shop's products as the database returns them: a shirt in two sizes (L dearer) and a bag. */
const shopProducts = [
    {
        id: "shirt", name: "تيشيرت قطن أسود", short_name: null, price: 15000, image_url: null, tag_color: null,
        is_archived: false, is_supply: false, is_filler: false,
        variants: [
            { id: "m", name: "M", price: null, image_url: null, is_enabled: true, display_order: 0 },
            { id: "l", name: "L", price: "17000", image_url: null, is_enabled: true, display_order: 1 },
        ],
    },
    { id: "bag", name: "حقيبة ظهر جلد", short_name: null, price: "45000", image_url: "bag.jpg", tag_color: "#ef4444", is_archived: false, is_supply: false, is_filler: false, variants: [] },
];

const read: OrderRead = {
    customer_name: "زينب علي",
    phone: "07700000003",
    secondary_phone: "",
    city: "بغداد",
    address: "الكرادة قرب ساحة الواثق",
    notes: "",
    payment: "cod",
    delivery: "",
    source: "whatsapp",
    items: [],
};

async function analyzed(response: Response) {
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    // The response is exactly what New Order and bulk upload read.
    expect(ScreenshotOrderSchema.parse(body.data)).toEqual(body.data);
    return body.data as ScreenshotOrder;
}

beforeEach(() => {
    vi.clearAllMocks();
    store.newTrial = false;
    budget.answer.mockResolvedValue({ data: { allowed: true, refused: null, reset_at: IN_15_MINUTES(), never_paid: false, half_crossed: false }, error: null });
    allowance.answer.mockImplementation((name: string) =>
        name === "take_screenshot_read"
            ? { data: { allowed: true, used: 1, limit: null, month: "2026-12-01" }, error: null }
            : { data: null, error: null });
    vi.mocked(verifyAccessToken).mockResolvedValue({ user: { id: "u1" }, error: null } as never);
    vi.mocked(extractOrderFromImage).mockResolvedValue(read);
    Object.assign(db, { allowed: true, tokens: [], steps: [], products: shopProducts, error: null });
});

describe("POST /api/orders/analyze-image", () => {
    it("401s without a token", async () => {
        const res = await POST(req("") as never);
        expect(res.status).toBe(401);
        expect(extractOrderFromImage).not.toHaveBeenCalled();
    });

    it("403s a signed-in account that belongs to no store", async () => {
        vi.mocked(resolveActiveTenant).mockResolvedValueOnce({ ok: false, status: 403, error: "No store" } as never);
        const res = await POST(req() as never);
        expect(res.status).toBe(403);
        expect(extractOrderFromImage).not.toHaveBeenCalled();
    });

    it("403s a member without orders.create, before charging the meter", async () => {
        db.allowed = false;
        const res = await POST(req() as never);
        expect(res.status).toBe(403);
        expect(consumeRateLimit).not.toHaveBeenCalled();
        expect(extractOrderFromImage).not.toHaveBeenCalled();
        expect(db.steps).toEqual([]);
    });

    it("meters per store, not per user, before reading the upload", async () => {
        const empty = new Request("http://x/api/orders/analyze-image", {
            method: "POST",
            headers: { Authorization: "Bearer tok" },
            body: new FormData(),
        });
        const res = await POST(empty as never);
        expect(res.status).toBe(400);
        expect(consumeRateLimit).toHaveBeenCalledWith("analyze-image:t1", 60, 60);
        expect(db.steps).toEqual([]);
    });

    it("gives a trial store in its first day half the store's allowance", async () => {
        store.newTrial = true;
        await POST(req() as never);
        expect(consumeRateLimit).toHaveBeenCalledWith("analyze-image:t1", 30, 60);
    });

    /** Audit C-02: the screenshot reader is counted in the platform's Gemini day too. */
    it("counts the read in the store's share and the platform's Gemini day, and pays Gemini with that ticket", async () => {
        vi.mocked(extractOrderFromImage).mockResolvedValueOnce(read);
        const res = await POST(req() as never);
        expect(res.status).toBe(200);
        expect(vi.mocked(consumeRateLimit).mock.calls.map(([key]) => key)).toEqual(["analyze-image:t1"]);
        expect(budget.answer.mock.calls).toEqual([
            ["consume_ai_budget", { _budget: "gemini", _tenant: "t1", _store_cap: 1_000, _never_paid_store_cap: 100, _never_paid_cap: 2_500, _platform_cap: 5_000, _window_seconds: 86_400 }],
        ]);
        expect(vi.mocked(extractOrderFromImage).mock.calls[0][0]).toBeInstanceOf(GeminiTicket);
    });

    /** Audit C-02: the trial halving used to stop at the route meter; the Gemini share was a full store's. */
    it("charges a trial store in its first day against the trial share of the Gemini day", async () => {
        store.newTrial = true;
        await POST(req() as never);
        expect(budget.answer).toHaveBeenCalledWith("consume_ai_budget", expect.objectContaining({ _budget: "gemini", _tenant: "t1", _store_cap: 100, _never_paid_store_cap: 100 }));
    });

    it("429s with the budget's code, without calling Gemini, once the store's share of the Gemini day is used", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        budget.answer.mockResolvedValueOnce({ data: { allowed: false, refused: "store", reset_at: IN_15_MINUTES(), never_paid: false }, error: null });
        const res = await POST(req() as never);
        expect(res.status).toBe(429);
        expect(res.headers.get("Retry-After")).toBe("900");
        expect(await res.json()).toMatchObject({ code: "gemini_store_day" });
        expect(extractOrderFromImage).not.toHaveBeenCalled();
        vi.mocked(console.warn).mockRestore();
    });

    /** Plans phase 2, round 5: Start reads 10 chat photos a month. */
    it("403s with the plan's numbers, before reading the photo or spending AI, once Start's month is used up", async () => {
        allowance.answer.mockReturnValueOnce({ data: { allowed: false, used: 10, limit: 10, month: "2026-12-01" }, error: null });
        const res = await POST(req() as never);
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ success: false, error: "plan_limit_reached", feature: "orders.screenshots", used: 10, limit: 10 });
        expect(budget.answer).not.toHaveBeenCalled();
        expect(extractOrderFromImage).not.toHaveBeenCalled();
        expect(db.steps).toEqual([]);
    });

    it("counts the photo for the session's store before Google is asked, and keeps it when the read comes back", async () => {
        await analyzed(await POST(req() as never));
        expect(allowance.answer.mock.calls).toEqual([["take_screenshot_read", { p_tenant_id: "t1" }]]);
    });

    it("gives the photo back when the AI day refuses it", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        budget.answer.mockResolvedValueOnce({ data: { allowed: false, refused: "store", reset_at: IN_15_MINUTES(), never_paid: false }, error: null });
        expect((await POST(req() as never)).status).toBe(429);
        expect(allowance.answer).toHaveBeenLastCalledWith("give_back_screenshot_read", { p_tenant_id: "t1", p_month: "2026-12-01" });
        vi.mocked(console.warn).mockRestore();
    });

    it("refuses (503) without calling Google when the photos cannot be counted", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        allowance.answer.mockReturnValueOnce({ data: null, error: { message: "db down" } });
        expect((await POST(req() as never)).status).toBe(503);
        expect(extractOrderFromImage).not.toHaveBeenCalled();
        logged.mockRestore();
    });

    it("refuses (503) when the limiter cannot answer, without calling Gemini", async () => {
        vi.mocked(consumeRateLimit).mockResolvedValueOnce({
            allowed: true, remaining: 60, resetAt: null, retryAfterSeconds: 0, error: "db down",
        });
        const res = await POST(req() as never);
        expect(res.status).toBe(503);
        expect(extractOrderFromImage).not.toHaveBeenCalled();
    });
});

describe("POST /api/orders/analyze-image: the store's products (A11)", () => {
    it("sends Gemini the session's store's products, read with the caller's own token, never a list or store from the request", async () => {
        vi.mocked(extractOrderFromImage).mockResolvedValueOnce(read);
        await analyzed(await POST(req("Bearer tok", { tenant_id: "t2", catalogue: JSON.stringify(["منتج متجر ثاني"]) }) as never));

        expect(db.tokens.every((token) => token === "tok")).toBe(true);
        expect(db.steps).toContainEqual(["from", "products"]);
        expect(db.steps).toContainEqual(["eq", "tenant_id", "t1"]);
        expect(db.steps.some((step) => step[0] === "eq" && step[2] === "t2")).toBe(false);
        expect(String(db.steps.find((step) => step[0] === "select")?.[1])).not.toMatch(/cost/);
        const [ticket, image, mimeType, labels] = vi.mocked(extractOrderFromImage).mock.calls[0];
        expect(ticket).toBeInstanceOf(GeminiTicket);
        expect(Buffer.isBuffer(image)).toBe(true);
        expect(mimeType).toBe("image/jpeg");
        expect(labels).toEqual(["تيشيرت قطن أسود - M", "تيشيرت قطن أسود - L", "حقيبة ظهر جلد"]);
    });

    it("answers with the products picked as the store's order lines, with quantities and each size's price", async () => {
        vi.mocked(extractOrderFromImage).mockResolvedValueOnce({ ...read, items: [{ ref: 2, quantity: 2 }, { ref: 3, quantity: 1 }] });
        const data = await analyzed(await POST(req() as never));
        expect(data.lines).toEqual([
            { product_id: "shirt", variant_id: "l", variant_name: "L", name: "تيشيرت قطن أسود", price: 17000, quantity: 2, image_url: "", tag_color: "#22c55e", is_open_box: false },
            { product_id: "bag", name: "حقيبة ظهر جلد", price: 45000, quantity: 1, image_url: "bag.jpg", tag_color: "#ef4444", is_open_box: false },
        ]);
        expect(data).toMatchObject({ customer_name: "زينب علي", phone: "07700000003", city: "بغداد", payment: "cod", source: "whatsapp", phone_issue: null });
        expect(data).not.toHaveProperty("items");
    });

    it("drops a number that is not on the list sent", async () => {
        vi.mocked(extractOrderFromImage).mockResolvedValueOnce({ ...read, items: [{ ref: 4, quantity: 1 }, { ref: 1, quantity: 1 }] });
        const data = await analyzed(await POST(req() as never));
        expect(data.lines.map((line) => [line.product_id, line.variant_id])).toEqual([["shirt", "m"]]);
    });

    it("sends at most ORDER_CATALOGUE_MAX_LINES lines, each one short line of text", async () => {
        db.products = Array.from({ length: 450 }, (_, index) => ({
            id: `p${index}`, name: `منتج ${index}\n${"ا".repeat(300)}`, price: 1000, is_archived: false, is_supply: false, is_filler: false,
        }));
        vi.mocked(extractOrderFromImage).mockResolvedValueOnce(read);
        await analyzed(await POST(req() as never));
        expect(db.steps).toContainEqual(["limit", ORDER_CATALOGUE_MAX_LINES]);
        const labels = vi.mocked(extractOrderFromImage).mock.calls[0][3] ?? [];
        expect(labels).toHaveLength(ORDER_CATALOGUE_MAX_LINES);
        expect(labels.every((label) => label.length <= 120 && !label.includes("\n"))).toBe(true);
    });

    it("still reads the customer when the products cannot be read, with no products picked", async () => {
        db.error = { message: "permission denied" };
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        vi.mocked(extractOrderFromImage).mockResolvedValueOnce({ ...read, items: [{ ref: 1, quantity: 1 }] });
        const data = await analyzed(await POST(req() as never));
        expect(vi.mocked(extractOrderFromImage).mock.calls[0][3]).toEqual([]);
        expect(data.lines).toEqual([]);
        expect(data.customer_name).toBe("زينب علي");
        expect(logged).toHaveBeenCalled();
        logged.mockRestore();
    });

    it("502s without the upstream detail when Gemini fails", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        vi.mocked(extractOrderFromImage).mockRejectedValueOnce(new Error("All Gemini models failed. gemini-3.6-flash: API key not valid"));
        const res = await POST(req() as never);
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ error: "Failed to analyze image" });
        // A failed read is no read: the month gets the photo back.
        expect(allowance.answer).toHaveBeenLastCalledWith("give_back_screenshot_read", { p_tenant_id: "t1", p_month: "2026-12-01" });
        logged.mockRestore();
    });
});

describe("POST /api/orders/analyze-image: the phone (A3b)", () => {
    it("keeps a number one digit short as read and says why, so the form never fills it as right", async () => {
        vi.mocked(extractOrderFromImage).mockResolvedValueOnce({ ...read, phone: "0770000003", secondary_phone: "077012345678" });
        const data = await analyzed(await POST(req() as never));
        expect([data.phone, data.phone_issue]).toEqual(["0770000003", "too_short"]);
        expect([data.secondary_phone, data.secondary_phone_issue]).toEqual(["077012345678", "too_long"]);
    });

    it("flags no phone that was not read", async () => {
        vi.mocked(extractOrderFromImage).mockResolvedValueOnce({ ...read, phone: "" });
        const data = await analyzed(await POST(req() as never));
        expect([data.phone, data.phone_issue, data.secondary_phone_issue]).toEqual(["", null, null]);
    });
});
