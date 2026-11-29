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

/**
 * Tried in order; the next one answers when one fails or runs out of time.
 * - gemini-flash-latest follows Google's current Flash, which thinks at
 *   "medium" by default. Reading an order off a voice note or a screenshot is
 *   copying, not reasoning, so "low" (Google: "minimizes latency and cost")
 *   keeps the merchant's wait short.
 * - gemini-3.5-flash-lite is Google's fastest current model and thinks
 *   minimally by default. (2.0 Flash is shut down; 2.5 Flash routes to 3.5
 *   Flash-Lite from 1 Dec 2026.)
 */
const MODELS: GeminiModel[] = [
    { name: "gemini-flash-latest", generationConfig: { thinkingConfig: { thinkingLevel: "low" } } },
    { name: "gemini-3.5-flash-lite" },
];

/**
 * How long one model may take before we move to the next. A normal read is
 * 5 to 10 seconds; on 28 Nov the first call after a billing top-up hung for
 * 3 minutes, and without a limit the merchant watches a spinner that long.
 */
export const GEMINI_MODEL_TIMEOUT_MS = 30_000;

/** One piece of a Gemini request: the prompt, or an inline file. */
export type GeminiPart = string | { inlineData: { data: string; mimeType: string } };

/**
 * Sends one request, falling back through MODELS, and returns the reply with
 * any markdown code fence removed. Throws when the key is missing or every
 * model fails; callers log the detail and never return it to the browser.
 */
export async function generateGeminiText(parts: GeminiPart[]): Promise<string> {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is not configured");
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

    let result;
    const errors: string[] = [];
    for (const { name, generationConfig } of MODELS) {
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
