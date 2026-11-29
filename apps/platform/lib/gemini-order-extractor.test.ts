// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

interface Call {
    model: string;
    /** What was sent: the prompt, then any inline file. */
    parts: unknown;
    generationConfig: unknown;
    timeout: number | undefined;
    signal: AbortSignal | undefined;
    answer: (text: string) => void;
    fail: (error: Error) => void;
}

const gemini = vi.hoisted(() => ({ calls: [] as Call[] }));

vi.mock("@google/generative-ai", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@google/generative-ai")>()),
    GoogleGenerativeAI: class {
        getGenerativeModel(params: { model: string; generationConfig?: unknown }, options?: { timeout?: number }) {
            return {
                generateContent: (parts: unknown, request?: { signal?: AbortSignal }) =>
                    new Promise((resolve, reject) => {
                        const call: Call = {
                            model: params.model,
                            parts,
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

import {
    askGemini,
    extractOrderFromImage,
    geminiOrderReply,
    parseImageOrder,
    GEMINI_MAX_OUTPUT_TOKENS,
    GEMINI_MODEL_TIMEOUT_MS,
    GEMINI_SECOND_MODEL_AFTER_MS,
} from "./gemini-order-extractor";

const LOW = { maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS, thinkingConfig: { thinkingLevel: "low" } };

/** A plain-text ask, as the text-box mic makes. */
const generateGeminiText = (parts: string[]) => askGemini(parts, { read: (reply) => reply });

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

describe("askGemini", () => {
    it("asks 3.6 Flash first, thinking low, with a time limit and an output cap", async () => {
        const reply = generateGeminiText(["prompt"]);
        await settle();
        expect(gemini.calls.map(({ model, generationConfig, timeout }) => ({ model, generationConfig, timeout }))).toEqual([
            { model: "gemini-3.6-flash", generationConfig: LOW, timeout: GEMINI_MODEL_TIMEOUT_MS },
        ]);
        gemini.calls[0].answer("قرب جامع");
        await expect(reply).resolves.toBe("قرب جامع");
    });

    it("asks for a JSON reply in the caller's shape, and reads it without a code fence", async () => {
        const responseSchema = geminiOrderReply(["phone"]);
        const reply = askGemini(["prompt"], { read: (text) => JSON.parse(text) as unknown, responseSchema });
        await settle();
        expect(gemini.calls[0].generationConfig).toEqual({ ...LOW, responseMimeType: "application/json", responseSchema });
        gemini.calls[0].answer('```json\n{"phone":"07701234567"}\n```');
        await expect(reply).resolves.toEqual({ phone: "07701234567" });
    });

    it("asks Flash-Lite at once when 3.6 Flash's reply can't be read, and logs its shape without the words", async () => {
        const reply = askGemini(["prompt"], { read: (text) => JSON.parse(text) as unknown });
        await settle();
        gemini.calls[0].answer('{}{"customer_name":"حيدر","phone":"0770"}');
        await settle();
        expect(gemini.calls.map((c) => c.model)).toEqual(["gemini-3.6-flash", "gemini-3.5-flash-lite"]);
        const warning = String(vi.mocked(console.warn).mock.calls[0]?.[0]);
        expect(warning).toContain("gemini-3.6-flash failed");
        expect(warning).toContain('{}{\\"x_x\\":\\"x\\",\\"x\\":\\"x\\"}');
        expect(warning).not.toMatch(/حيدر|0770/);
        gemini.calls[1].answer('{"phone":"07701234567"}');
        await expect(reply).resolves.toEqual({ phone: "07701234567" });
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

describe("geminiOrderReply", () => {
    it("is an object whose text fields and products are all required, products as line numbers with quantities", () => {
        expect(geminiOrderReply(["phone", "city"])).toEqual({
            type: "object",
            properties: {
                phone: { type: "string" },
                city: { type: "string" },
                items: {
                    type: "array",
                    items: { type: "object", properties: { ref: { type: "integer" }, quantity: { type: "integer" } }, required: ["ref", "quantity"] },
                },
            },
            required: ["phone", "city", "items"],
        });
    });
});

describe("parseImageOrder", () => {
    it("reads the fields and empties missing or wrong-typed ones", () => {
        expect(parseImageOrder('{"customer_name":"علي","phone":"07701234567","city":7}')).toEqual({
            customer_name: "علي",
            phone: "07701234567",
            secondary_phone: "",
            city: "",
            address: "",
            notes: "",
            payment: "",
            delivery: "",
            source: "",
            items: [],
        });
    });

    it("turns a phone copied as written into the stored form", () => {
        const order = parseImageOrder(JSON.stringify({ phone: "٠٧٧٠ ١٢٣ ٤٥٦٧", secondary_phone: "+964 780-111-2222" }));
        expect([order.phone, order.secondary_phone]).toEqual(["07701234567", "07801112222"]);
    });

    it("keeps the digits of a phone that is not an Iraqi mobile, so the form can say what is wrong", () => {
        // 29 Nov 2026: 07700000003 came back one 0 short.
        expect(parseImageOrder(JSON.stringify({ phone: "0770 000 003" })).phone).toBe("0770000003");
    });

    it("keeps only a governorate, payment, delivery time and app the form offers", () => {
        const order = parseImageOrder(JSON.stringify({ city: "النجف", payment: "prepaid", delivery: "6:30", source: "meta" }));
        expect([order.city, order.payment, order.delivery, order.source]).toEqual(["النجف", "prepaid", "06:30", "meta"]);
        const odd = parseImageOrder(JSON.stringify({ city: "لندن", payment: "card", delivery: "tomorrow", source: "telegram" }));
        expect([odd.city, odd.payment, odd.delivery, odd.source]).toEqual(["", "", "", ""]);
    });

    it("keeps products that are lines of the list sent, once each, 1 to 99 pieces", () => {
        const items = parseImageOrder(JSON.stringify({
            items: [{ ref: 2, quantity: 2 }, { ref: 2, quantity: 1 }, { ref: 3 }, { ref: 4, quantity: 1 }, { ref: 1, quantity: 300 }],
        }), 3).items;
        expect(items).toEqual([{ ref: 2, quantity: 3 }, { ref: 3, quantity: 1 }, { ref: 1, quantity: 99 }]);
        expect(parseImageOrder(JSON.stringify({ items: [{ ref: 1, quantity: 1 }] })).items).toEqual([]);
    });

    it("refuses a reply that is not an order object", () => {
        expect(() => parseImageOrder("[]")).toThrow();
        expect(() => parseImageOrder("the customer is Ali")).toThrow();
    });
});

describe("extractOrderFromImage", () => {
    const image = Buffer.from("png");

    it("sends the store's products as numbered lines with the screenshot and checks the numbers against them", async () => {
        const read = extractOrderFromImage(image, "image/png", ["تيشيرت قطن أسود - M", "حقيبة ظهر جلد"]);
        await settle();
        const [prompt, file] = gemini.calls[0].parts as [string, { inlineData: { data: string; mimeType: string } }];
        expect(prompt).toContain("The shop's products:\n1. تيشيرت قطن أسود - M\n2. حقيبة ظهر جلد\n");
        expect(prompt).toContain("never correct a number that looks too short or too long");
        expect(file.inlineData).toEqual({ data: image.toString("base64"), mimeType: "image/png" });
        expect(gemini.calls[0].generationConfig).toMatchObject({
            responseMimeType: "application/json",
            responseSchema: { required: ["customer_name", "phone", "secondary_phone", "city", "address", "payment", "delivery", "source", "notes", "items"] },
        });
        gemini.calls[0].answer(JSON.stringify({ phone: "07700000003", items: [{ ref: 2, quantity: 1 }, { ref: 3, quantity: 1 }] }));
        await expect(read).resolves.toMatchObject({ phone: "07700000003", items: [{ ref: 2, quantity: 1 }] });
    });

    it("reads without products when the store has none listed (the Telegram bot)", async () => {
        const read = extractOrderFromImage(image, "image/jpeg");
        await settle();
        expect(gemini.calls[0].parts).toEqual([expect.stringContaining("(this shop has no products listed)"), expect.anything()]);
        gemini.calls[0].answer(JSON.stringify({ customer_name: "زينب", items: [{ ref: 1, quantity: 2 }], notes: "قطعتين" }));
        await expect(read).resolves.toMatchObject({ customer_name: "زينب", items: [], notes: "قطعتين" });
    });
});
