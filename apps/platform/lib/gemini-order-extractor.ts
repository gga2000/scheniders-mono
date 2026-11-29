import { GoogleGenerativeAI, type GenerationConfig } from "@google/generative-ai";
import { providerBaseUrls } from "./env";

export interface ExtractedOrder {
    customer_name: string;
    phone: string;
    secondary_phone: string;
    city: string;
    address: string;
}

const PROMPT = `
You are analyzing a customer chat screenshot from Instagram or TikTok in Arabic.
Extract the following information:

1. Customer name/username - The person's name or Instagram/TikTok username
2. Customer phone number(s) - Look for Iraqi phone numbers (07XXXXXXXXX format)
3. Customer address - Full address including city/governorate and detailed location

Please respond ONLY in this exact JSON format (no markdown, no code blocks):
{
  "customer_name": "customer's name or username in Arabic/English",
  "phone": "primary phone number in 07XXXXXXXXX format",
  "secondary_phone": "secondary phone if available, otherwise empty string",
  "city": "governorate/city name in Arabic",
  "address": "full detailed address in Arabic"
}

Important:
- Extract the customer name from the chat (could be a real name like "علي محمد" or username like "nu90ha")
- Extract phone numbers even if they have spaces, dashes, or are in Arabic numerals
- Convert Arabic numerals (٠١٢٣...) to English (0123...)
- Remove all formatting from phone numbers (spaces, dashes, +964)
- If multiple phone numbers exist, put the first one in "phone" and second in "secondary_phone"
- For the city, extract only the governorate name (e.g., بغداد, واسط, البصرة, ديالى)
- Include the full detailed address

If you cannot find certain information, use empty strings for those fields.
`;

/**
 * The SDK's GenerationConfig predates Gemini 3's thinking setting. The SDK
 * sends generationConfig to the API as it is, so the field reaches Google.
 */
interface GeminiGenerationConfig extends GenerationConfig {
    thinkingConfig?: { thinkingLevel: "low" };
}

interface GeminiModel {
    name: string;
    generationConfig?: GeminiGenerationConfig;
}

/*
 * Pinned models, not the gemini-flash-latest alias (Google's newest Flash,
 * hot-swapped). On 29 Nov every pinned or aliased model had stretches of
 * "high demand" (503 after ~11 s) or hangs, and the fastest one changed
 * within minutes: 3.5 Flash-Lite read a voice order in 0.8 s, then 6 to 12 s
 * and a 503, while 3.6 Flash answered the same order in 1.7 s. So the second
 * model is not only a fallback: it starts as soon as the first is slow (see
 * GEMINI_SECOND_MODEL_AFTER_MS) and the first good answer wins.
 *
 * 3.6 Flash thinks "medium" by default; reading an order or writing down a
 * voice note is copying, not reasoning, so "low" (Google: "minimizes latency
 * and cost"). Flash-Lite thinks minimally by default. (2.0 Flash is shut
 * down; 2.5 Flash routes to 3.5 Flash-Lite from 1 Dec 2026.)
 */
const MODELS: GeminiModel[] = [
    { name: "gemini-3.6-flash", generationConfig: { thinkingConfig: { thinkingLevel: "low" } } },
    { name: "gemini-3.5-flash-lite" },
];

/**
 * When the second model starts if the first has not answered. A normal read
 * takes 1 to 3 seconds; past this, waiting on a busy model costs the merchant
 * more than a second paid read (~1 IQD) costs Fermi.
 */
export const GEMINI_SECOND_MODEL_AFTER_MS = 4_000;

/**
 * How long one model may take before it is given up. On 28 Nov the first call
 * after a billing top-up hung for 3 minutes; without a limit the merchant
 * watches a spinner that long.
 */
export const GEMINI_MODEL_TIMEOUT_MS = 30_000;

/** One piece of a Gemini request: the prompt, or an inline file. */
export type GeminiPart = string | { inlineData: { data: string; mimeType: string } };

/**
 * Sends one request and returns the reply with any markdown code fence
 * removed. The first model is asked at once; the second when the first fails
 * or has not answered within GEMINI_SECOND_MODEL_AFTER_MS. The first good
 * answer wins and the other request is cancelled. `json` asks Google for a
 * JSON reply: on 29 Nov 3.6 Flash answered an order prompt in prose without it.
 * Throws when the key is missing or every model fails; callers log the detail
 * and never return it to the browser.
 */
export async function generateGeminiText(parts: GeminiPart[], { json = false }: { json?: boolean } = {}): Promise<string> {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is not configured");
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const errors: string[] = [];
    const cancels: AbortController[] = [];

    const ask = async ({ name, generationConfig }: GeminiModel, cancel: AbortController): Promise<string> => {
        const startedAt = Date.now();
        try {
            const model = genAI.getGenerativeModel(
                { model: name, generationConfig: json ? { ...generationConfig, responseMimeType: "application/json" } : generationConfig },
                { baseUrl: providerBaseUrls.GEMINI_API_BASE_URL, timeout: GEMINI_MODEL_TIMEOUT_MS },
            );
            const result = await model.generateContent(parts, { signal: cancel.signal });
            const text = result.response.text();
            console.log(`[gemini] used ${name} in ${Date.now() - startedAt} ms`);
            return text;
        } catch (error) {
            // A request we cancelled because the other model answered first
            // is not a failure.
            if (!cancel.signal.aborted) {
                const msg = (error as Error).message || String(error);
                errors.push(`${name}: ${msg}`);
                console.warn(`[gemini] ${name} failed after ${Date.now() - startedAt} ms: ${msg}`);
            }
            throw error;
        }
    };

    const text = await new Promise<string>((resolve, reject) => {
        let next = 0;
        let running = 0;
        let settled = false;
        let secondModelTimer: ReturnType<typeof setTimeout> | undefined;

        const finish = (outcome: () => void) => {
            settled = true;
            clearTimeout(secondModelTimer);
            cancels.forEach((cancel) => cancel.abort());
            outcome();
        };

        const startNext = () => {
            if (settled || next >= MODELS.length) return;
            const choice = MODELS[next];
            next += 1;
            running += 1;
            clearTimeout(secondModelTimer);
            secondModelTimer = setTimeout(startNext, GEMINI_SECOND_MODEL_AFTER_MS);
            const cancel = new AbortController();
            cancels.push(cancel);
            ask(choice, cancel).then(
                (reply) => {
                    if (!settled) finish(() => resolve(reply));
                },
                () => {
                    running -= 1;
                    if (settled) return;
                    if (next < MODELS.length) startNext();
                    else if (running === 0) finish(() => reject(new Error(`All Gemini models failed.\n${errors.join("\n")}`)));
                },
            );
        };

        startNext();
    });

    return text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
}

export async function extractOrderFromImage(
    buffer: Buffer,
    mimeType: string
): Promise<ExtractedOrder> {
    const text = await generateGeminiText(
        [PROMPT, { inlineData: { data: buffer.toString("base64"), mimeType } }],
        { json: true },
    );
    return JSON.parse(text) as ExtractedOrder;
}
