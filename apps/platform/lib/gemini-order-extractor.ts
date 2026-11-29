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

export interface GeminiModel {
    name: string;
    generationConfig?: GeminiGenerationConfig;
}

const LOW_THINKING: GeminiGenerationConfig = { thinkingConfig: { thinkingLevel: "low" } };

/*
 * Each list is tried in order; the next model answers when one fails or runs
 * out of time. Models are pinned: on 29 Nov the gemini-flash-latest alias
 * (Google's newest Flash) answered "high demand" or hung past 30 s on 4 of 4
 * reads, while gemini-3.5-flash-lite read the same voice order, every field
 * right, in 0.8 to 1.4 s. (2.0 Flash is shut down; 2.5 Flash routes to 3.5
 * Flash-Lite from 1 Dec 2026.)
 */

/**
 * Writing down what was said («احجي الطلب», the text-box mic): copying, not
 * reasoning, so Flash-Lite (Google's fastest) goes first, with 3.6 Flash
 * behind it.
 */
export const LISTENING_MODELS: GeminiModel[] = [
    { name: "gemini-3.5-flash-lite" },
    { name: "gemini-3.6-flash", generationConfig: LOW_THINKING },
];

/**
 * Reading a chat screenshot: Flash-Lite misread «البصرة» as «البصري» in a
 * test chat, so 3.6 Flash goes first, thinking "low" (Google: "minimizes
 * latency and cost"; its default is "medium").
 */
const READING_MODELS: GeminiModel[] = [
    { name: "gemini-3.6-flash", generationConfig: LOW_THINKING },
    { name: "gemini-3.5-flash-lite" },
];

/**
 * How long one model may take before we move to the next. A normal read is
 * 1 to 10 seconds; on 28 Nov the first call after a billing top-up hung for
 * 3 minutes, and without a limit the merchant watches a spinner that long.
 */
export const GEMINI_MODEL_TIMEOUT_MS = 30_000;

/** One piece of a Gemini request: the prompt, or an inline file. */
export type GeminiPart = string | { inlineData: { data: string; mimeType: string } };

/**
 * Sends one request, falling back through `models`, and returns the reply with
 * any markdown code fence removed. Throws when the key is missing or every
 * model fails; callers log the detail and never return it to the browser.
 */
export async function generateGeminiText(parts: GeminiPart[], models: GeminiModel[] = READING_MODELS): Promise<string> {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is not configured");
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

    let result;
    const errors: string[] = [];
    for (const { name, generationConfig } of models) {
        const startedAt = Date.now();
        try {
            const model = genAI.getGenerativeModel(
                { model: name, generationConfig },
                { baseUrl: providerBaseUrls.GEMINI_API_BASE_URL, timeout: GEMINI_MODEL_TIMEOUT_MS },
            );
            result = await model.generateContent(parts);
            console.log(`[gemini] used ${name} in ${Date.now() - startedAt} ms`);
            break;
        } catch (error) {
            const msg = (error as Error).message || String(error);
            errors.push(`${name}: ${msg}`);
            console.warn(`[gemini] ${name} failed after ${Date.now() - startedAt} ms: ${msg}`);
        }
    }

    if (!result) {
        throw new Error(`All Gemini models failed.\n${errors.join("\n")}`);
    }

    const text = (await result.response).text();
    return text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
}

export async function extractOrderFromImage(
    buffer: Buffer,
    mimeType: string
): Promise<ExtractedOrder> {
    const text = await generateGeminiText([
        PROMPT,
        { inlineData: { data: buffer.toString("base64"), mimeType } },
    ]);
    return JSON.parse(text) as ExtractedOrder;
}
