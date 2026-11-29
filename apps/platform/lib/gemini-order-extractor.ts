import { GoogleGenerativeAI, SchemaType, type GenerationConfig, type ResponseSchema } from "@google/generative-ai";
import { z } from "zod";
import { GeminiTicket } from "@/lib/gemini-budget";
import { providerBaseUrls } from "./env";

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
/**
 * The most one reply may run to, thinking included. Every reader's answer is
 * a few hundred tokens (an order's fields, a voice note's words, capped at
 * 2,000 characters); the cap keeps a reply that runs on from running up the
 * bill.
 */
export const GEMINI_MAX_OUTPUT_TOKENS = 8_192;

const MODELS: GeminiModel[] = [
    { name: "gemini-3.6-flash", generationConfig: { maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS, thinkingConfig: { thinkingLevel: "low" } } },
    { name: "gemini-3.5-flash-lite", generationConfig: { maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS } },
];

/** Google bills audio at 32 tokens a second. */
const AUDIO_TOKENS_PER_SECOND = 32;

/**
 * How long a recording plays, as Google measures it, for a file our own
 * reader (lib/voice/recording-seconds.ts) could not count. Counting tokens is
 * free; it is asked before a paid listen so a long recording is refused
 * unheard. Throws when Google cannot be asked: the caller refuses the
 * recording then, never sends it unmeasured.
 */
export async function geminiAudioSeconds(audio: Buffer, mimeType: string): Promise<number> {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is not configured");
    }
    const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY).getGenerativeModel(
        { model: MODELS[0].name },
        { baseUrl: providerBaseUrls.GEMINI_API_BASE_URL, timeout: GEMINI_MODEL_TIMEOUT_MS },
    );
    const { totalTokens } = await model.countTokens({
        contents: [{ role: "user", parts: [{ inlineData: { data: audio.toString("base64"), mimeType } }] }],
    });
    return totalTokens / AUDIO_TOKENS_PER_SECOND;
}

/**
 * When the second model starts if the first has not answered. A normal read
 * takes 1 to 3 seconds; past this, waiting on a busy model costs the merchant
 * more than a second paid request (~1 IQD) costs Fermi. The second request is
 * spent from the daily budget like the first.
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

/** A JSON object of plain text fields, all of them always present. */
export function geminiTextFields(names: readonly string[]): ResponseSchema {
    return {
        type: SchemaType.OBJECT,
        properties: Object.fromEntries(names.map((name) => [name, { type: SchemaType.STRING }])),
        required: [...names],
    };
}

export interface GeminiAsk<T> {
    /**
     * Turns the reply into the caller's value. A throw counts as that model
     * failing, so the other model is asked: on 29 Nov 3.6 Flash in JSON mode
     * once sent a reply JSON.parse refused, and the merchant got an error
     * though the other model would have read the order.
     */
    read: (reply: string) => T;
    /**
     * The JSON shape Google must reply in; leave out for plain text. JSON mode
     * alone (responseMimeType) did not stop that bad reply; a schema makes
     * Google keep to the shape.
     */
    responseSchema?: ResponseSchema;
}

/**
 * The reply's layout without its words (letters and digits become x), so a
 * reply that could not be read can be logged without the customer's details.
 */
function replyShape(reply: string): string {
    return JSON.stringify(reply.slice(0, 80).replace(/[\p{L}\p{N}]+/gu, "x"));
}

/**
 * Sends one request and returns the first reply `read` accepts. The first
 * model is asked at once; the second when the first fails (an error, or a
 * reply `read` refuses) or has not answered within
 * GEMINI_SECOND_MODEL_AFTER_MS. The other request is then cancelled. Any
 * markdown code fence is removed before `read` sees the reply.
 * The ticket is the first request, counted in the platform's daily budget
 * (spendGeminiCall), and pays for that request only. The second model is a
 * second paid request: another unit is spent for the same store before it
 * starts, and it is not started when the budget refuses that unit.
 * Throws when the key is missing or every model fails; callers log the detail
 * and never return it to the browser.
 */
export async function askGemini<T>(ticket: GeminiTicket, parts: GeminiPart[], { read, responseSchema }: GeminiAsk<T>): Promise<T> {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is not configured");
    }
    GeminiTicket.redeem(ticket);

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const errors: string[] = [];
    const cancels: AbortController[] = [];

    const ask = async ({ name, generationConfig }: GeminiModel, cancel: AbortController): Promise<T> => {
        const startedAt = Date.now();
        try {
            const model = genAI.getGenerativeModel(
                {
                    model: name,
                    generationConfig: responseSchema
                        ? { ...generationConfig, responseMimeType: "application/json", responseSchema }
                        : generationConfig,
                },
                { baseUrl: providerBaseUrls.GEMINI_API_BASE_URL, timeout: GEMINI_MODEL_TIMEOUT_MS },
            );
            const result = await model.generateContent(parts, { signal: cancel.signal });
            const reply = result.response.text().replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
            let value: T;
            try {
                value = read(reply);
            } catch (error) {
                // The error's name only: a JSON.parse message quotes the start
                // of the reply, which can be a customer's name or phone.
                throw new Error(`reply could not be read (${(error as Error).name}); shape ${replyShape(reply)}`);
            }
            console.log(`[gemini] used ${name} in ${Date.now() - startedAt} ms`);
            return value;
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

    /** Spends one more unit of the budget for a model after the first; false when it is refused. */
    const payForAnother = async (name: string): Promise<boolean> => {
        const spend = await GeminiTicket.spendAnother(ticket);
        if (!spend.ok) {
            errors.push(`${name}: not started, the budget refused it (${spend.code})`);
            console.warn(`[gemini] ${name} not started: the budget refused it (${spend.code})`);
            return false;
        }
        GeminiTicket.redeem(spend.ticket);
        return true;
    };

    return new Promise<T>((resolve, reject) => {
        let next = 0;
        // Models asked, or being paid for, that have not failed yet.
        let running = 0;
        let settled = false;
        let secondModelTimer: ReturnType<typeof setTimeout> | undefined;

        const finish = (outcome: () => void) => {
            settled = true;
            clearTimeout(secondModelTimer);
            cancels.forEach((cancel) => cancel.abort());
            outcome();
        };

        const failed = () => {
            running -= 1;
            if (settled) return;
            if (next < MODELS.length) startNext();
            else if (running === 0) finish(() => reject(new Error(`All Gemini models failed.\n${errors.join("\n")}`)));
        };

        const launch = (choice: GeminiModel) => {
            secondModelTimer = setTimeout(startNext, GEMINI_SECOND_MODEL_AFTER_MS);
            const cancel = new AbortController();
            cancels.push(cancel);
            ask(choice, cancel).then((value) => {
                if (!settled) finish(() => resolve(value));
            }, failed);
        };

        const startNext = () => {
            if (settled || next >= MODELS.length) return;
            const choice = MODELS[next];
            const first = next === 0;
            next += 1;
            running += 1;
            clearTimeout(secondModelTimer);
            if (first) {
                launch(choice);
                return;
            }
            // A unit spent here is not given back if the first model answers
            // while it is being spent: the budget may count one request too
            // many, never one too few.
            payForAnother(choice.name).then(
                (paid) => {
                    if (settled) return;
                    if (paid) launch(choice);
                    else failed();
                },
                (error: unknown) => {
                    const msg = error instanceof Error ? error.message : String(error);
                    errors.push(`${choice.name}: not started, the budget could not be read (${msg})`);
                    console.error(`[gemini] ${choice.name} not started: the budget could not be read: ${msg}`);
                    failed();
                },
            );
        };

        startNext();
    });
}

const field = z.string().catch("");

const ImageOrderReply = z.object({
    customer_name: field,
    phone: field,
    secondary_phone: field,
    city: field,
    address: field,
});

export type ExtractedOrder = z.infer<typeof ImageOrderReply>;

const IMAGE_ORDER_SCHEMA = geminiTextFields(Object.keys(ImageOrderReply.shape));

/** Gemini's reply to a screenshot; a reply that is not a JSON object is an error. */
export function parseImageOrder(reply: string): ExtractedOrder {
    const parsed = ImageOrderReply.safeParse(JSON.parse(reply));
    if (!parsed.success) throw new Error("reply is not an order object");
    return parsed.data;
}

export async function extractOrderFromImage(
    ticket: GeminiTicket,
    buffer: Buffer,
    mimeType: string
): Promise<ExtractedOrder> {
    return askGemini(ticket, [PROMPT, { inlineData: { data: buffer.toString("base64"), mimeType } }], {
        read: parseImageOrder,
        responseSchema: IMAGE_ORDER_SCHEMA,
    });
}
