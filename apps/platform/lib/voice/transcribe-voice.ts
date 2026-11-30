import { askGemini } from "@/lib/gemini-order-extractor";
import type { GeminiTicket } from "@/lib/gemini-budget";

/**
 * The text-box mic in browsers without a free speech service: Gemini writes
 * down what was said, and the words go into the box like typed text.
 */

export type TypingLanguage = "ar" | "en";

const PROMPT: Record<TypingLanguage, string> = {
    ar: `
Write down exactly what is said in this recording. The speaker is an Iraqi shop owner filling a text box, usually in Iraqi Arabic, sometimes with English words.
Write Arabic words in Arabic letters, as said, in the dialect (do not turn it into formal Arabic). Write English words and brand names in Latin letters. Write numbers as Latin digits.
Do not add, explain, translate or answer anything.
Reply with only the words. If there is no speech, reply with nothing.
`,
    en: `
Write down exactly what is said in this recording. The speaker is a shop owner filling a text box, usually in English, sometimes with Arabic words.
Write English words in Latin letters and Arabic words in Arabic letters. Write numbers as digits.
Do not add, explain, translate or answer anything.
Reply with only the words. If there is no speech, reply with nothing.
`,
};

/** The longest text one recording may put in a box. */
const MAX_TEXT_LENGTH = 2_000;

/** Gemini's reply as box text: trimmed, without wrapping quotes, bounded. */
export function typedText(reply: string): string {
    return reply
        .trim()
        .replace(/^["«“]+|["»”]+$/g, "")
        .trim()
        .slice(0, MAX_TEXT_LENGTH);
}

export async function transcribeVoice(ticket: GeminiTicket, audio: Buffer, mimeType: string, language: TypingLanguage): Promise<string> {
    return askGemini(ticket, [PROMPT[language], { inlineData: { data: audio.toString("base64"), mimeType } }], { read: typedText });
}
