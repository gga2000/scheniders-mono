// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// consume_ai_budget, behind the real lib/gemini-budget.
const budget = vi.hoisted(() => ({ answer: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: vi.fn(),
    createSupabaseServerClientWithToken: () => ({
        rpc: async () => ({ data: true, error: null }),
    }),
    createSupabaseServiceClient: () => ({
        rpc: (name: string, args: Record<string, unknown>) => ({ single: async () => budget.answer(name, args) }),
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
vi.mock("@/lib/voice/transcribe-voice", () => ({
    transcribeVoice: vi.fn(),
}));

vi.mock("@/lib/voice/recording-length", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/voice/recording-length")>()),
    recordingLength: vi.fn(async () => ({ seconds: 3, statedSeconds: 3 })),
}));

import { POST } from "./route";
import { recordingLength } from "@/lib/voice/recording-length";
import { verifyAccessToken } from "@/lib/supabase-server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { transcribeVoice } from "@/lib/voice/transcribe-voice";

/** First bytes of a WebM (EBML) recording, padded past the 12-byte sniff. */
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

function req(
    audio: Blob | null,
    { auth = "Bearer tok", lang, contentLength }: { auth?: string; lang?: string; contentLength?: number } = {},
): Request {
    const form = new FormData();
    if (audio) form.set("audio", new File([audio], "voice", { type: "audio/webm" }));
    if (lang !== undefined) form.set("lang", lang);
    const headers: Record<string, string> = {};
    if (auth) headers.Authorization = auth;
    if (contentLength !== undefined) headers["content-length"] = String(contentLength);
    return new Request("http://x/api/voice/transcribe", { method: "POST", headers, body: form });
}

const REFUSED = { allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 3600 };
const ALLOWED = { allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0 };

beforeEach(() => {
    vi.clearAllMocks();
    store.newTrial = false;
    budget.answer.mockResolvedValue({ data: { allowed: true, refused: null, reset_at: "2026-11-30T00:00:00Z", never_paid: false, half_crossed: false }, error: null });
    vi.mocked(verifyAccessToken).mockResolvedValue({ user: { id: "u1" }, error: null } as never);
});

describe("POST /api/voice/transcribe", () => {
    it("401s without a token", async () => {
        const res = await POST(req(new Blob([WEBM]), { auth: "" }) as never);
        expect(res.status).toBe(401);
        expect(transcribeVoice).not.toHaveBeenCalled();
    });

    it("meters 300 per store per day, 100 of them each member's own", async () => {
        await POST(req(null) as never);
        expect(vi.mocked(consumeRateLimit).mock.calls).toEqual([
            ["voice-transcribe:t1:u1", 100, 86_400],
            ["voice-transcribe:t1", 300, 86_400],
        ]);
    });

    /** Audit C-09: any member, a viewer too, could use up the whole store's 300. */
    it("429s a member past their own share without spending the store's day", async () => {
        vi.mocked(consumeRateLimit).mockResolvedValueOnce(REFUSED);
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(429);
        expect(vi.mocked(consumeRateLimit).mock.calls.map(([key]) => key)).toEqual(["voice-transcribe:t1:u1"]);
        expect(transcribeVoice).not.toHaveBeenCalled();
    });

    it("429s once the store's day is used up, without calling Gemini", async () => {
        vi.mocked(consumeRateLimit).mockResolvedValueOnce(ALLOWED).mockResolvedValueOnce(REFUSED);
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(429);
        expect(transcribeVoice).not.toHaveBeenCalled();
    });

    it("gives a trial store in its first day half the store's day", async () => {
        store.newTrial = true;
        await POST(req(null) as never);
        expect(consumeRateLimit).toHaveBeenCalledWith("voice-transcribe:t1", 150, 86_400);
        expect(consumeRateLimit).toHaveBeenCalledWith("voice-transcribe:t1:u1", 100, 86_400);
    });

    /** Audit C-08. */
    it("413s a body declared past 1 MB plus the form's room before reading it or charging the meter", async () => {
        const res = await POST(req(new Blob([WEBM]), { contentLength: 1_048_576 + 65_537 }) as never);
        expect(res.status).toBe(413);
        expect(consumeRateLimit).not.toHaveBeenCalled();
    });

    it("refuses with the budget's code, without calling Gemini, when the platform's Gemini day is used up", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        budget.answer.mockResolvedValueOnce({ data: { allowed: false, refused: "platform", reset_at: "2026-11-30T00:00:00Z", never_paid: false }, error: null });
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(503);
        expect(await res.json()).toMatchObject({ code: "gemini_platform_day" });
        expect(transcribeVoice).not.toHaveBeenCalled();
        vi.mocked(console.error).mockRestore();
    });

    /** Audit C-02: the trial halving used to stop at the route meter; the Gemini share was a full store's. */
    it("charges the store's Gemini share, the trial share for a trial store in its first day", async () => {
        vi.mocked(transcribeVoice).mockResolvedValue("مرحبا");
        await POST(req(new Blob([WEBM])) as never);
        expect(budget.answer).toHaveBeenLastCalledWith("consume_ai_budget", { _budget: "gemini", _tenant: "t1", _store_cap: 1_000, _never_paid_store_cap: 1_000, _never_paid_cap: 2_500, _platform_cap: 5_000, _window_seconds: 86_400 });
        store.newTrial = true;
        await POST(req(new Blob([WEBM])) as never);
        expect(budget.answer).toHaveBeenLastCalledWith("consume_ai_budget", expect.objectContaining({ _budget: "gemini", _store_cap: 100, _never_paid_store_cap: 100 }));
    });

    it("400s with no recording", async () => {
        const res = await POST(req(null) as never);
        expect(res.status).toBe(400);
    });

    it("413s a recording over 1 MB", async () => {
        const big = new Uint8Array(1_048_577);
        big.set(WEBM);
        const res = await POST(req(new Blob([big])) as never);
        expect(res.status).toBe(413);
        expect(transcribeVoice).not.toHaveBeenCalled();
    });

    it("413s a recording longer than 30 s however small its file, without calling Gemini", async () => {
        vi.mocked(recordingLength).mockResolvedValueOnce({ seconds: 40, statedSeconds: 40 });
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(413);
        expect(transcribeVoice).not.toHaveBeenCalled();
    });

    /** Audit N-06: a decoder that fills gaps in the file's timeline would play, and bill, its stated length. */
    it("413s a recording whose own timeline runs far past its sound, without calling Gemini", async () => {
        const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.mocked(recordingLength).mockResolvedValueOnce({ seconds: 10, statedSeconds: 600 });
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(413);
        expect(await res.json()).toEqual({ error: "Recording too long" });
        expect(transcribeVoice).not.toHaveBeenCalled();
        warned.mockRestore();
    });

    it("502s when the recording cannot be measured, without calling Gemini", async () => {
        vi.mocked(recordingLength).mockRejectedValueOnce(new Error("count failed"));
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(502);
        expect(transcribeVoice).not.toHaveBeenCalled();
    });

    it("415s bytes that are not a recording", async () => {
        const res = await POST(req(new Blob([new Uint8Array(16).fill(0x41)])) as never);
        expect(res.status).toBe(415);
        expect(transcribeVoice).not.toHaveBeenCalled();
    });

    it("returns the words, in the language asked, with the type read from the bytes", async () => {
        vi.mocked(transcribeVoice).mockResolvedValueOnce("Size large, black");
        const res = await POST(req(new Blob([WEBM]), { lang: "en" }) as never);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, text: "Size large, black" });
        expect(vi.mocked(transcribeVoice).mock.calls[0].slice(2)).toEqual(["audio/webm", "en"]);
    });

    it("treats an unknown language as Arabic", async () => {
        vi.mocked(transcribeVoice).mockResolvedValueOnce("قرب جامع");
        await POST(req(new Blob([WEBM]), { lang: "fr" }) as never);
        expect(vi.mocked(transcribeVoice).mock.calls[0][3]).toBe("ar");
    });

    it("502s without the upstream detail when Gemini fails", async () => {
        vi.mocked(transcribeVoice).mockRejectedValueOnce(new Error("GEMINI_API_KEY is not configured"));
        const res = await POST(req(new Blob([WEBM])) as never);
        expect(res.status).toBe(502);
        expect(JSON.stringify(await res.json())).not.toContain("GEMINI");
    });
});
