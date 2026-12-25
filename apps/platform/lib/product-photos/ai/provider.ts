import { createHash } from "node:crypto";
import { z } from "zod";
import { env, providerBaseUrls } from "@/lib/env";

/**
 * The AIs that can make a product photo. One is in use at a time
 * (AI_PHOTO_PROVIDER); both get the same words and the same pictures.
 *
 *  google  Gemini Nano Banana 3, paid through the app's own GEMINI_API_KEY:
 *          $0.034 a picture of 1024 px ($0.050 at 2048 px).
 *  muse    Meta's Muse Image 2.0 through the Vercel AI Gateway, $0.010 a
 *          picture of 2048 px, from the Vercel team's prepaid AI balance.
 *          There is no key: the function shows its own Vercel token.
 *
 * Every picture is paid for when it is asked for, so nothing here asks twice.
 * Prices of 25 Dec 2026.
 */
export type PhotoAi = { name: "google"; key: string } | { name: "muse"; token: string };

export interface Picture {
    bytes: Buffer;
    type: "image/jpeg" | "image/png";
}

export interface PhotoRequest {
    /** Names the pictures by their place in the list: image 1, image 2. */
    prompt: string;
    pictures: Picture[];
    /** The shop it is for (tenant id). */
    shop: string;
}

/** The AI will not make this photo, by its own safety rules. The same photo gets the same answer. */
export class PhotoRefusedError extends Error {
    constructor(reason: string) {
        super(`the AI refused the photo: ${reason}`);
        this.name = "PhotoRefusedError";
    }
}

/** Most pictures take 10 to 40 seconds. */
const ANSWER_MS = 120_000;

/** The AI in use, with what opens it. Null when this server has nothing to open it with. */
export function photoAi(request: Request): PhotoAi | null {
    if (env.AI_PHOTO_PROVIDER === "muse") {
        // Vercel gives a function its token with each request; one from an earlier request may have run out.
        const token = request.headers.get("x-vercel-oidc-token") ?? env.VERCEL_OIDC_TOKEN;
        return token ? { name: "muse", token } : null;
    }
    return env.GEMINI_API_KEY ? { name: "google", key: env.GEMINI_API_KEY } : null;
}

/** Has the picture made. Throws PhotoRefusedError when the AI will not, any other error when it could not. */
export function askForPhoto(ai: PhotoAi, request: PhotoRequest): Promise<Buffer> {
    return ai.name === "muse" ? askMuse(ai.token, request) : askGoogle(ai.key, request);
}

async function post(url: string, auth: Record<string, string>, body: object): Promise<{ status: number; answer: unknown }> {
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(ANSWER_MS),
    });
    return { status: res.status, answer: parsed(await res.text()) };
}

/** Null when it is not JSON (a proxy's error page): the status then says what went wrong. */
function parsed(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

// ── Muse ─────────────────────────────────────────────────────────────────────
// https://vercel.com/docs/ai-gateway/modalities/image-generation/openai
// https://dev.meta.ai/docs/muse-image

const museAnswer = z.object({ data: z.array(z.object({ b64_json: z.string().min(1) })).min(1) });
const museError = z.object({
    error: z.object({ message: z.string(), type: z.string().nullish(), code: z.union([z.string(), z.number()]).nullish() }),
});

async function askMuse(token: string, { prompt, pictures, shop }: PhotoRequest): Promise<Buffer> {
    const { status, answer } = await post(`${providerBaseUrls.AI_GATEWAY_BASE_URL}/v1/images/edits`, { Authorization: `Bearer ${token}` }, {
        model: "meta/muse-image-2.0",
        // Its own way to name a picture in the words.
        prompt: prompt.replace(/\bimage (\d)\b/gi, "@Image$1"),
        images: pictures.map(({ bytes, type }) => ({ image_url: `data:${type};base64,${bytes.toString("base64")}` })),
        n: 1,
        size: "2048x2048",
        output_format: "png",
        // Lets Meta stop one shop that misuses this, not the whole app. A hash: they never learn which shop.
        user: createHash("sha256").update(shop).digest("hex"),
    });
    const made = museAnswer.safeParse(answer);
    if (made.success) return Buffer.from(made.data.data[0].b64_json, "base64");

    const failed = museError.safeParse(answer);
    if (!failed.success) throw new Error(`Muse: HTTP ${status} without a picture`);
    const { message, type, code } = failed.data.error;
    if (code === "content_policy_violation") throw new PhotoRefusedError(message);
    throw new Error(`Muse: HTTP ${status} ${code ?? type ?? ""}: ${message.slice(0, 300)}`);
}

// ── Google ───────────────────────────────────────────────────────────────────
// https://aistudio.google.com/api-reference/generate-content

const googleAnswer = z.object({
    promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
    candidates: z.array(z.object({
        finishReason: z.string().optional(),
        content: z.object({
            parts: z.array(z.object({
                /** A sketch the AI made on the way, not the picture. */
                thought: z.boolean().optional(),
                inlineData: z.object({ data: z.string().min(1) }).optional(),
            })).optional(),
        }).optional(),
    })).optional(),
});
const googleError = z.object({ error: z.object({ message: z.string(), status: z.string().optional() }) });

/** Finish reasons that are a refusal of this photo; the others (NO_IMAGE, IMAGE_OTHER, MAX_TOKENS) are a run gone wrong. */
const GOOGLE_REFUSALS = new Set([
    "SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION",
    "IMAGE_SAFETY", "IMAGE_PROHIBITED_CONTENT", "IMAGE_RECITATION",
]);

async function askGoogle(key: string, { prompt, pictures }: PhotoRequest): Promise<Buffer> {
    const { status, answer } = await post(`${providerBaseUrls.GEMINI_API_BASE_URL}/v1beta/models/gemini-nano-banana-3:generateContent`, { "x-goog-api-key": key }, {
        contents: [{
            role: "user",
            parts: [
                ...pictures.map(({ bytes, type }) => ({ inlineData: { mimeType: type, data: bytes.toString("base64") } })),
                { text: prompt },
            ],
        }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: "1:1", imageSize: "1K" } },
    });
    const failed = googleError.safeParse(answer);
    if (failed.success) throw new Error(`Google: HTTP ${status} ${failed.data.error.status ?? ""}: ${failed.data.error.message.slice(0, 300)}`);
    const read = googleAnswer.safeParse(answer);
    if (!read.success) throw new Error(`Google: HTTP ${status} without a picture`);

    const [candidate] = read.data.candidates ?? [];
    const picture = candidate?.content?.parts?.findLast((part) => part.inlineData && !part.thought);
    if (picture?.inlineData) return Buffer.from(picture.inlineData.data, "base64");

    const blocked = read.data.promptFeedback?.blockReason;
    if (blocked) throw new PhotoRefusedError(blocked);
    const reason = candidate?.finishReason ?? "no candidate";
    if (GOOGLE_REFUSALS.has(reason)) throw new PhotoRefusedError(reason);
    throw new Error(`Google: no picture (${reason})`);
}
