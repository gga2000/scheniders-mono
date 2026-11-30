// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const perm = vi.hoisted(() => ({ allowed: true }));
/** The store's products (from), answered from `db` and recorded, with the token each client was made with. */
const db = vi.hoisted(() => ({
    tokens: [] as string[],
    steps: [] as unknown[][],
    products: [] as unknown[],
    error: null as { message: string } | null,
}));
// consume_ai_budget, behind the real lib/gemini-budget.
const budget = vi.hoisted(() => ({ answer: vi.fn() }));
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
            rpc: async () => ({ data: perm.allowed, error: null }),
            from: (table: string) => (db.steps.push(["from", table]), query),
        };
    },
    createSupabaseServiceClient: () => ({
        rpc: (name: string, args: Record<string, unknown>) => ({ single: async () => budget.answer(name, args) }),
    }),
}));
vi.mock("@/lib/auth/resolve-active-tenant", () => ({
    resolveActiveTenant: vi.fn(async () => ({ ok: true, tenantId: "t1", role: "employee", platformAdmin: false })),
}));
const store = vi.hoisted(() => ({ newTrial: false, ok: true }));
vi.mock("@/lib/auth/new-trial-store", () => ({
    readNewTrialStore: vi.fn(async () => (store.ok ? { ok: true, newTrial: store.newTrial } : { ok: false, error: "down" })),
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: vi.fn(async () => ({ allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0 })),
    rateLimitHeaders: () => ({}),
}));
vi.mock("@/lib/voice/order-from-voice", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/voice/order-from-voice")>()),
    extractOrderFromVoice: vi.fn(),
}));

vi.mock("@/lib/voice/recording-length", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/voice/recording-length")>()),
    recordingLength: vi.fn(async () => ({ seconds: 3, statedSeconds: 3 })),
}));

import { POST } from "./route";
import { recordingLength } from "@/lib/voice/recording-length";
import { verifyAccessToken } from "@/lib/supabase-server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { extractOrderFromVoice, type VoiceOrder } from "@/lib/voice/order-from-voice";
import { GeminiTicket } from "@/lib/gemini-budget";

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
    { id: "bag", name: "حقيبة ظهر جلد", short_name: null, price: "45000", image_url: null, tag_color: null, is_archived: false, is_supply: false, is_filler: false, variants: [] },
];
const SHOP_LIST = ["تيشيرت قطن أسود - M", "تيشيرت قطن أسود - L", "حقيبة ظهر جلد"];

/** First bytes of a WebM (EBML) recording, padded past the 12-byte sniff. */
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const HEARD: VoiceOrder = {
    customer_name: "حيدر", phone: "07701234567", secondary_phone: "", city: "بغداد", address: "الكرادة", notes: "",
    internal_notes: "", payment: "", delivery: "", source: "", items: [{ ref: 1, quantity: 2 }],
};

function req(audio: Blob | null, auth = "Bearer tok", catalogue?: string, contentLength?: number): Request {
    const form = new FormData();
    if (audio) form.set("audio", new File([audio], "order", { type: "audio/webm" }));
    if (catalogue !== undefined) form.set("catalogue", catalogue);
    const headers: Record<string, string> = {};
    if (auth) headers.Authorization = auth;
    if (contentLength !== undefined) headers["content-length"] = String(contentLength);
    return new Request("http://x/api/orders/analyze-voice", { method: "POST", headers, body: form });
}

const buckets = () => vi.mocked(consumeRateLimit).mock.calls.map(([key]) => key);
const RESET_AT = "2026-11-30T00:00:00Z";
const budgetSays = (refused: "store" | "platform" | null) => ({
    data: refused === null
        ? { allowed: true, refused, reset_at: RESET_AT, never_paid: false, half_crossed: false }
        : { allowed: false, refused, reset_at: RESET_AT, never_paid: false },
    error: null,
});

beforeEach(() => {
    vi.clearAllMocks();
    store.newTrial = false;
    store.ok = true;
    budget.answer.mockResolvedValue(budgetSays(null));
    Object.assign(db, { tokens: [], steps: [], products: shopProducts, error: null });
    vi.mocked(verifyAccessToken).mockResolvedValue({ user: { id: "u1" }, error: null } as never);
});

describe("POST /api/orders/analyze-voice", () => {
    it("401s without a token", async () => {
        const res = await POST(req(new Blob([WEBM]), "") as never);
        expect(res.status).toBe(401);
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    it("403s a member without orders.create, before charging the meter", async () => {
        perm.allowed = false;
        const res = await POST(req(new Blob([WEBM])) as never);
        perm.allowed = true;
        expect(res.status).toBe(403);
        expect(consumeRateLimit).not.toHaveBeenCalled();
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    it("meters 100 listens per store per day", async () => {
        await POST(req(null) as never);
        expect(consumeRateLimit).toHaveBeenCalledWith("analyze-voice:t1", 100, 86_400);
    });

    it("429s once the store's day is used up, without calling Gemini", async () => {
        vi.mocked(consumeRateLimit).mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 3600 });
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(429);
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    it("400s with no recording", async () => {
        const res = await POST(req(null) as never);
        expect(res.status).toBe(400);
    });

    it("413s a recording over 2 MB", async () => {
        const big = new Uint8Array(2_097_153);
        big.set(WEBM);
        const res = await POST(req(new Blob([big])) as never);
        expect(res.status).toBe(413);
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    it("413s a recording longer than a minute however small its file, without calling Gemini", async () => {
        vi.mocked(recordingLength).mockResolvedValueOnce({ seconds: 400, statedSeconds: 400 });
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(413);
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    /** Audit N-06: a decoder that fills gaps in the file's timeline would play, and bill, its stated length. */
    it("413s a recording whose own timeline runs far past its sound, with the same message, without calling Gemini", async () => {
        const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.mocked(recordingLength).mockResolvedValueOnce({ seconds: 20, statedSeconds: 3_600 });
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(413);
        expect(await res.json()).toEqual({ error: "Recording too long" });
        expect(budget.answer).not.toHaveBeenCalled();
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
        expect(String(warned.mock.calls[0]?.[0])).toContain("stating 3600.0 s");
        warned.mockRestore();
    });

    it("502s when the recording cannot be measured, without calling Gemini", async () => {
        vi.mocked(recordingLength).mockRejectedValueOnce(new Error("count failed"));
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(502);
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    it("415s bytes that are not a recording, whatever the label says", async () => {
        const res = await POST(req(new Blob([new Uint8Array(16).fill(0x41)])) as never);
        expect(res.status).toBe(415);
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    it("returns what Gemini heard, sending the type read from the bytes", async () => {
        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce(HEARD);
        const res = await POST(req(new Blob([WEBM]), "Bearer tok", JSON.stringify(SHOP_LIST)) as never);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: HEARD });
        expect(vi.mocked(extractOrderFromVoice).mock.calls[0][2]).toBe("audio/webm");
    });

    /** Audit C-08: the form used to be read whole before its size was checked. */
    it("413s a body declared past the recording and product caps before reading it or charging the meter", async () => {
        const res = await POST(req(new Blob([WEBM]), "Bearer tok", undefined, 2_097_152 + 400 * 363 + 65_537) as never);
        expect(res.status).toBe(413);
        expect(consumeRateLimit).not.toHaveBeenCalled();
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    it("reads a body declared within the caps, or with no length at all", async () => {
        vi.mocked(extractOrderFromVoice).mockResolvedValue(HEARD);
        expect((await POST(req(new Blob([WEBM]), "Bearer tok", undefined, 2_097_152 + 400 * 363 + 65_536) as never)).status).toBe(200);
        expect((await POST(req(new Blob([WEBM])) as never)).status).toBe(200);
    });

    /** Audit C-02: a fresh signup used to get every paid allowance in full. */
    it("gives a trial store in its first day half the listens, and refuses when its age cannot be read", async () => {
        store.newTrial = true;
        await POST(req(null) as never);
        expect(consumeRateLimit).toHaveBeenCalledWith("analyze-voice:t1", 50, 86_400);
        store.ok = false;
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(503);
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    it("counts the listen in the store's share and the platform's Gemini day in one step, only once it is about to be paid for", async () => {
        vi.mocked(recordingLength).mockResolvedValueOnce({ seconds: 400, statedSeconds: 400 });
        await POST(req(new Blob([WEBM])) as never);
        expect(budget.answer).not.toHaveBeenCalled();

        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce(HEARD);
        await POST(req(new Blob([WEBM])) as never);
        expect(budget.answer.mock.calls).toEqual([
            ["consume_ai_budget", { _budget: "gemini", _tenant: "t1", _store_cap: 1_000, _never_paid_store_cap: 1_000, _never_paid_cap: 2_500, _platform_cap: 5_000, _window_seconds: 86_400 }],
        ]);
        expect(buckets()).toEqual(["analyze-voice:t1", "analyze-voice:t1"]);
        expect(vi.mocked(extractOrderFromVoice).mock.calls[0][0]).toBeInstanceOf(GeminiTicket);
    });

    /** Audit C-02: the trial halving used to stop at the route meter; the Gemini share was a full store's. */
    it("charges a trial store in its first day against the trial share of the Gemini day", async () => {
        store.newTrial = true;
        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce(HEARD);
        await POST(req(new Blob([WEBM])) as never);
        expect(budget.answer).toHaveBeenCalledWith("consume_ai_budget", expect.objectContaining({ _budget: "gemini", _tenant: "t1", _store_cap: 100, _never_paid_store_cap: 100 }));
    });

    it("refuses without calling Gemini when the store's share or the platform's day is used up, or the counters cannot be read", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.spyOn(console, "error").mockImplementation(() => {});
        budget.answer.mockResolvedValueOnce(budgetSays("store"));
        let res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(429);
        expect(await res.json()).toMatchObject({ code: "gemini_store_day" });

        budget.answer.mockResolvedValueOnce(budgetSays("platform"));
        res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(503);
        expect(await res.json()).toMatchObject({ code: "gemini_platform_day" });

        budget.answer.mockResolvedValueOnce({ data: null, error: { message: "connection refused" } });
        res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(503);
        expect(await res.json()).toMatchObject({ code: "gemini_budget_unreadable" });
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
        vi.mocked(console.warn).mockRestore();
        vi.mocked(console.error).mockRestore();
    });

    it("502s without the upstream detail when Gemini fails", async () => {
        vi.mocked(extractOrderFromVoice).mockRejectedValueOnce(new Error("GEMINI_API_KEY is not configured"));
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(502);
        expect(JSON.stringify(await res.json())).not.toContain("GEMINI");
    });
});

/** Audit N-04: the browser's product list went into the prompt, so its size, not the recording's, set the bill. */
describe("POST /api/orders/analyze-voice: the store's products", () => {
    it("sends Gemini the session's store's products, read with the caller's own token, never the list or a store from the request", async () => {
        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce({ ...HEARD, items: [] });
        const huge = Array.from({ length: 400 }, (_, index) => `${index} ${String.fromCodePoint(0x1f600).repeat(59)}`);
        const form = new FormData();
        form.set("audio", new File([WEBM], "order", { type: "audio/webm" }));
        form.set("catalogue", JSON.stringify(huge));
        form.set("tenant_id", "t2");
        const res = await POST(new Request("http://x/api/orders/analyze-voice", { method: "POST", headers: { Authorization: "Bearer tok" }, body: form }) as never);
        expect(res.status).toBe(200);

        expect(db.tokens.every((token) => token === "tok")).toBe(true);
        expect(db.steps).toContainEqual(["from", "products"]);
        expect(db.steps).toContainEqual(["eq", "tenant_id", "t1"]);
        expect(db.steps.some((step) => step[0] === "eq" && step[2] === "t2")).toBe(false);
        expect(db.steps).toContainEqual(["limit", 400]);
        expect(String(db.steps.find((step) => step[0] === "select")?.[1])).not.toMatch(/cost/);
        expect(vi.mocked(extractOrderFromVoice).mock.calls[0][3]).toEqual(SHOP_LIST);
    });

    it("numbers the products heard on the list the browser sent, whatever its order", async () => {
        // Gemini picked the bag (3) and the shirt in L (2) of the store's list.
        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce({ ...HEARD, items: [{ ref: 3, quantity: 1 }, { ref: 2, quantity: null }] });
        const browser = ["حقيبة ظهر جلد", "قميص كتان", "تيشيرت قطن أسود - L", "تيشيرت قطن أسود - M"];
        const { data } = await (await POST(req(new Blob([WEBM]), "Bearer tok", JSON.stringify(browser)) as never)).json();
        expect(data.items).toEqual([{ ref: 1, quantity: 1 }, { ref: 3, quantity: null }]);
        expect(data.notes).toBe("");
    });

    it("writes a product heard that the browser's list does not have into the notes, so it is not lost", async () => {
        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce({ ...HEARD, notes: "اتصل قبل", items: [{ ref: 1, quantity: 2 }, { ref: 3, quantity: null }] });
        const { data } = await (await POST(req(new Blob([WEBM]), "Bearer tok", JSON.stringify(["تيشيرت قطن أسود - M"])) as never)).json();
        expect(data.items).toEqual([{ ref: 1, quantity: 2 }]);
        expect(data.notes).toBe("اتصل قبل\nمنتجات انسمعت: حقيبة ظهر جلد");

        // A page that sent no list, or one that is not JSON, gets every product heard in the notes.
        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce({ ...HEARD, items: [{ ref: 1, quantity: 2 }, { ref: 3, quantity: null }] });
        const bare = await (await POST(req(new Blob([WEBM]), "Bearer tok", "not json") as never)).json();
        expect(bare.data.items).toEqual([]);
        expect(bare.data.notes).toBe("منتجات انسمعت: تيشيرت قطن أسود - M × 2، حقيبة ظهر جلد");
    });

    it("matches two lines with the same text in turn", async () => {
        db.products = [
            { id: "a", name: "سوار", price: 5000, is_archived: false, is_supply: false, is_filler: false },
            { id: "b", name: "سوار", price: 7000, is_archived: false, is_supply: false, is_filler: false },
        ];
        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce({ ...HEARD, items: [{ ref: 2, quantity: 1 }] });
        const { data } = await (await POST(req(new Blob([WEBM]), "Bearer tok", JSON.stringify(["خاتم", "سوار", "سوار"])) as never)).json();
        expect(data.items).toEqual([{ ref: 3, quantity: 1 }]);
    });

    it("still reads the customer when the products cannot be read, with no products to pick", async () => {
        db.error = { message: "permission denied" };
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce({ ...HEARD, items: [{ ref: 1, quantity: 1 }] });
        const { data } = await (await POST(req(new Blob([WEBM]), "Bearer tok", JSON.stringify(SHOP_LIST)) as never)).json();
        expect(vi.mocked(extractOrderFromVoice).mock.calls[0][3]).toEqual([]);
        expect(data.items).toEqual([]);
        expect(data.customer_name).toBe("حيدر");
        expect(logged).toHaveBeenCalled();
        logged.mockRestore();
    });

    it("reads no products for a recording it refuses", async () => {
        vi.mocked(recordingLength).mockResolvedValueOnce({ seconds: 400, statedSeconds: 400 });
        await POST(req(new Blob([WEBM])) as never);
        expect(db.steps).toEqual([]);
    });
});
