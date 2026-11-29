// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

interface Call {
    model: string;
    generationConfig: unknown;
    timeout: number | undefined;
    signal: AbortSignal | undefined;
    answer: (text: string) => void;
    fail: (error: Error) => void;
}

const gemini = vi.hoisted(() => ({ calls: [] as Call[] }));

vi.mock("@google/generative-ai", () => ({
    GoogleGenerativeAI: class {
        getGenerativeModel(params: { model: string; generationConfig?: unknown }, options?: { timeout?: number }) {
            return {
                generateContent: (_parts: unknown, request?: { signal?: AbortSignal }) =>
                    new Promise((resolve, reject) => {
                        const call: Call = {
                            model: params.model,
                            generationConfig: params.generationConfig,
                            timeout: options?.timeout,
                            signal: request?.signal,
                            answer: (text) => resolve({ response: { text: () => text } }),
                            fail: reject,
                        };
                        request?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
                        gemini.calls.push(call);
                    }),
            };
        }
    },
}));

import { generateGeminiText, GEMINI_MODEL_TIMEOUT_MS, GEMINI_SECOND_MODEL_AFTER_MS } from "./gemini-order-extractor";

const LOW = { thinkingConfig: { thinkingLevel: "low" } };

/** Lets the helper's promise callbacks run. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
    vi.useFakeTimers();
    gemini.calls = [];
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("generateGeminiText", () => {
    it("asks 3.6 Flash first, thinking low, with a time limit", async () => {
        const reply = generateGeminiText(["prompt"]);
        await settle();
        expect(gemini.calls.map(({ model, generationConfig, timeout }) => ({ model, generationConfig, timeout }))).toEqual([
            { model: "gemini-3.6-flash", generationConfig: LOW, timeout: GEMINI_MODEL_TIMEOUT_MS },
        ]);
        gemini.calls[0].answer("قرب جامع");
        await expect(reply).resolves.toBe("قرب جامع");
    });

    it("asks for a JSON reply when the caller needs one", async () => {
        const reply = generateGeminiText(["prompt"], { json: true });
        await settle();
        expect(gemini.calls[0].generationConfig).toEqual({ ...LOW, responseMimeType: "application/json" });
        gemini.calls[0].answer('```json\n{"phone":"07701234567"}\n```');
        await expect(reply).resolves.toBe('{"phone":"07701234567"}');
    });

    it("starts Flash-Lite at once when 3.6 Flash fails", async () => {
        const reply = generateGeminiText(["prompt"]);
        await settle();
        gemini.calls[0].fail(new Error("503 high demand"));
        await settle();
        expect(gemini.calls.map((c) => c.model)).toEqual(["gemini-3.6-flash", "gemini-3.5-flash-lite"]);
        expect(gemini.calls[1].timeout).toBe(GEMINI_MODEL_TIMEOUT_MS);
        gemini.calls[1].answer("ok");
        await expect(reply).resolves.toBe("ok");
    });

    it("starts Flash-Lite alongside when 3.6 Flash is slow, takes the first answer, cancels the other", async () => {
        const reply = generateGeminiText(["prompt"]);
        await settle();
        await vi.advanceTimersByTimeAsync(GEMINI_SECOND_MODEL_AFTER_MS - 1);
        expect(gemini.calls).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(gemini.calls.map((c) => c.model)).toEqual(["gemini-3.6-flash", "gemini-3.5-flash-lite"]);
        gemini.calls[1].answer("from lite");
        await expect(reply).resolves.toBe("from lite");
        expect(gemini.calls[0].signal?.aborted).toBe(true);
        expect(console.warn).not.toHaveBeenCalled();
    });

    it("still takes 3.6 Flash's answer if it comes first after Flash-Lite started", async () => {
        const reply = generateGeminiText(["prompt"]);
        await vi.advanceTimersByTimeAsync(GEMINI_SECOND_MODEL_AFTER_MS);
        gemini.calls[0].answer("from flash");
        await expect(reply).resolves.toBe("from flash");
        expect(gemini.calls[1].signal?.aborted).toBe(true);
    });

    it("fails with every model's reason when both fail", async () => {
        const reply = generateGeminiText(["prompt"]);
        const failed = expect(reply).rejects.toThrow(/All Gemini models failed.\n.*gemini-3.6-flash: 503[\s\S]*gemini-3.5-flash-lite: timed out/);
        await settle();
        gemini.calls[0].fail(new Error("503"));
        await settle();
        gemini.calls[1].fail(new Error("timed out"));
        await failed;
    });

    it("refuses without a key", async () => {
        vi.stubEnv("GEMINI_API_KEY", "");
        await expect(generateGeminiText(["prompt"])).rejects.toThrow("GEMINI_API_KEY is not configured");
    });
});
