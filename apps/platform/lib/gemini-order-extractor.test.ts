// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const gemini = vi.hoisted(() => ({
    models: [] as { model: string; generationConfig: unknown; timeout: number | undefined }[],
    replies: [] as Array<() => Promise<{ response: { text: () => string } }>>,
}));

vi.mock("@google/generative-ai", () => ({
    GoogleGenerativeAI: class {
        getGenerativeModel(params: { model: string; generationConfig?: unknown }, options?: { timeout?: number }) {
            gemini.models.push({ model: params.model, generationConfig: params.generationConfig, timeout: options?.timeout });
            const reply = gemini.replies.shift();
            return { generateContent: () => (reply ? reply() : Promise.reject(new Error("no reply"))) };
        }
    },
}));

import { generateGeminiText, GEMINI_MODEL_TIMEOUT_MS, LISTENING_MODELS } from "./gemini-order-extractor";

const answer = (text: string) => async () => ({ response: { text: () => text } });

beforeEach(() => {
    gemini.models = [];
    gemini.replies = [];
    vi.stubEnv("GEMINI_API_KEY", "test-key");
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("generateGeminiText", () => {
    it("reads with 3.6 Flash first, thinking low, with a time limit", async () => {
        gemini.replies.push(answer("{}"));
        await generateGeminiText(["prompt"]);
        expect(gemini.models).toEqual([
            {
                model: "gemini-3.6-flash",
                generationConfig: { thinkingConfig: { thinkingLevel: "low" } },
                timeout: GEMINI_MODEL_TIMEOUT_MS,
            },
        ]);
    });

    it("listens with Flash-Lite first", async () => {
        gemini.replies.push(answer("قرب جامع"));
        await expect(generateGeminiText(["prompt"], LISTENING_MODELS)).resolves.toBe("قرب جامع");
        expect(gemini.models).toEqual([{ model: "gemini-3.5-flash-lite", generationConfig: undefined, timeout: GEMINI_MODEL_TIMEOUT_MS }]);
    });

    it("moves to the next model when one runs out of time", async () => {
        gemini.replies.push(async () => {
            throw new Error("Request aborted when fetching gemini-3.6-flash");
        });
        gemini.replies.push(answer('```json\n{"phone":"07701234567"}\n```'));
        await expect(generateGeminiText(["prompt"])).resolves.toBe('{"phone":"07701234567"}');
        expect(gemini.models.map((m) => m.model)).toEqual(["gemini-3.6-flash", "gemini-3.5-flash-lite"]);
        expect(gemini.models[1].timeout).toBe(GEMINI_MODEL_TIMEOUT_MS);
    });
});
