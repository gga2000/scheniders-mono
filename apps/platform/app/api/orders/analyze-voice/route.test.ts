// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const perm = vi.hoisted(() => ({ allowed: true }));
vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: vi.fn(),
    createSupabaseServerClientWithToken: () => ({
        rpc: async () => ({ data: perm.allowed, error: null }),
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
    recordingLength: vi.fn(async () => 3),
}));

import { POST } from "./route";
import { recordingLength } from "@/lib/voice/recording-length";
import { verifyAccessToken } from "@/lib/supabase-server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { extractOrderFromVoice, type VoiceOrder } from "@/lib/voice/order-from-voice";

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

beforeEach(() => {
    vi.clearAllMocks();
    store.newTrial = false;
    store.ok = true;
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
        vi.mocked(recordingLength).mockResolvedValueOnce(400);
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(413);
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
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
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: HEARD });
        expect(vi.mocked(extractOrderFromVoice).mock.calls[0][2]).toBe("audio/webm");
    });

    it("sends the shop's product names along, trimmed to what one listen may carry", async () => {
        vi.mocked(extractOrderFromVoice).mockResolvedValue(HEARD);
        const many = Array.from({ length: 450 }, (_, index) => `قميص ${index}`);
        await POST(req(new Blob([WEBM]), "Bearer tok", JSON.stringify(["  تيشيرت   أسود - M ", ...many])) as never);
        const sent = vi.mocked(extractOrderFromVoice).mock.calls[0][3];
        expect(sent[0]).toBe("تيشيرت أسود - M");
        expect(sent).toHaveLength(400);
        await POST(req(new Blob([WEBM]), "Bearer tok", "not json") as never);
        expect(vi.mocked(extractOrderFromVoice).mock.calls[1][3]).toEqual([]);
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

    it("counts the listen in the store's share and the platform's Gemini day, only once it is about to be paid for", async () => {
        vi.mocked(recordingLength).mockResolvedValueOnce(400);
        await POST(req(new Blob([WEBM])) as never);
        expect(buckets()).toEqual(["analyze-voice:t1"]);

        vi.mocked(consumeRateLimit).mockClear();
        vi.mocked(extractOrderFromVoice).mockResolvedValueOnce(HEARD);
        await POST(req(new Blob([WEBM])) as never);
        expect(buckets()).toEqual(["analyze-voice:t1", "gemini-store:t1", "gemini-platform"]);
        expect(consumeRateLimit).toHaveBeenCalledWith("gemini-platform", 5_000, 86_400);
        expect(consumeRateLimit).toHaveBeenCalledWith("gemini-store:t1", 1_000, 86_400);
    });

    it("refuses without calling Gemini when the platform's Gemini day is used up, or its counter cannot be read", async () => {
        const allowed = { allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0 };
        vi.mocked(consumeRateLimit)
            .mockResolvedValueOnce(allowed)
            .mockResolvedValueOnce(allowed)
            .mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 600 });
        let res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(503);
        expect(await res.json()).toMatchObject({ code: "gemini_platform_day" });

        vi.mocked(consumeRateLimit)
            .mockResolvedValueOnce(allowed)
            .mockResolvedValueOnce({ ...allowed, error: "connection refused" });
        res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(503);
        expect(await res.json()).toMatchObject({ code: "gemini_budget_unreadable" });
        expect(extractOrderFromVoice).not.toHaveBeenCalled();
    });

    it("502s without the upstream detail when Gemini fails", async () => {
        vi.mocked(extractOrderFromVoice).mockRejectedValueOnce(new Error("GEMINI_API_KEY is not configured"));
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(502);
        expect(JSON.stringify(await res.json())).not.toContain("GEMINI");
    });
});
