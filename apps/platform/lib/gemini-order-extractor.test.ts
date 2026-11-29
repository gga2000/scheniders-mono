// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const gemini = vi.hoisted(() => ({
    models: [] as { model: string; timeout: number | undefined }[],
    replies: [] as Array<() => Promise<{ response: { text: () => string } }>>,
}));

vi.mock("@google/generative-ai", () => ({
    GoogleGenerativeAI: class {
        getGenerativeModel(params: { model: string }, options?: { timeout?: number }) {
            gemini.models.push({ model: params.model, timeout: options?.timeout });
            const reply = gemini.replies.shift();
            return { generateContent: () => (reply ? reply() : Promise.reject(new Error("no reply"))) };
        }
    },
}));

import { generateGeminiText, GEMINI_MODEL_TIMEOUT_MS } from "./gemini-order-extractor";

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
    it("gives every model a time limit", async () => {
        gemini.replies.push(answer("{}"));
        await generateGeminiText(["prompt"]);
        expect(gemini.models).toEqual([{ model: "gemini-flash-latest", timeout: GEMINI_MODEL_TIMEOUT_MS }]);
    });

    it("moves to the next model when one runs out of time", async () => {
        gemini.replies.push(async () => {
            throw new Error("Request aborted when fetching gemini-flash-latest");
        });
        gemini.replies.push(answer('```json\n{"phone":"07701234567"}\n```'));
        await expect(generateGeminiText(["prompt"])).resolves.toBe('{"phone":"07701234567"}');
        expect(gemini.models.map((m) => m.model)).toEqual(["gemini-flash-latest", "gemini-2.5-flash"]);
    });
});
