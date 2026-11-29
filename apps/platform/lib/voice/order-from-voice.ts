import { z } from "zod";
import { askGemini, geminiOrderReply } from "@/lib/gemini-order-extractor";
import { catalogueLabel, ORDER_CATALOGUE_MAX_LINES } from "@/lib/orders/order-catalogue";
import { orderReadOf, readItems, readText, type OrderRead } from "@/lib/orders/order-read";
import { catalogueText, cityRule, deliveryRule, itemsRule, PAYMENT_RULE } from "@/lib/orders/order-reader-prompt";

/**
 * «احجي الطلب»: the merchant says the order out loud on New Order, Gemini
 * listens to the recording and the form fills itself. The merchant still
 * checks it and presses save; nothing here writes an order. The chat
 * screenshot reader (lib/gemini-order-extractor.ts) asks by the same rules.
 */

function promptFor(catalogue: readonly string[]): string {
    return `
You are listening to an Iraqi shop owner saying a customer's delivery order out loud, in Iraqi Arabic (sometimes mixed with English words).
Write down only what they say about the order.

Fields:
- customer_name: the customer's name as said, in Arabic letters (or Latin if said as a username).
- phone: the customer's phone. Iraqi mobiles are 11 digits starting 07. People say them digit by digit or in groups ("صفر سبعة سبعة صفر", "سبعمية وسبعين", "double seven"). Write Latin digits only, like 07701234567.
- secondary_phone: a second phone if one is said, same format, else "".
${cityRule("said")}
- address: the rest of the location (district, street, nearest landmark), in Arabic, without the governorate name.
${itemsRule("said")}
${PAYMENT_RULE}
${deliveryRule("said")}
- source: where the order came from, only if said: "whatsapp" (واتساب)، "meta" (فيسبوك، انستا، ماسنجر)، "tiktok" (تيك توك)، "shop" (من المحل، حضوري)، "other" (any other place)، else "".
- internal_notes: what they say is for the team only, not for the customer or the invoice (ملاحظة داخلية، للموظفين، لا تكتبها بالفاتورة)، short, in Arabic, else "".
- notes: anything else said about the order (pieces or products not in the list, sizes, colours, when to call), short, in Arabic, the way it was said. Not what already went into the fields above.

The shop's products:
${catalogueText(catalogue)}

Never guess or invent: a field that was not said is "" (items: []).
If the recording has no speech, every field is "" and items is [].
Reply ONLY with JSON, no markdown:
{"customer_name":"","phone":"","secondary_phone":"","city":"","address":"","items":[{"ref":1,"quantity":1}],"payment":"","delivery":"","source":"","internal_notes":"","notes":""}
`;
}

const VoiceOrderReply = z.object({
    customer_name: readText,
    phone: readText,
    secondary_phone: readText,
    city: readText,
    address: readText,
    payment: readText,
    delivery: readText,
    source: readText,
    internal_notes: readText,
    notes: readText,
    items: readItems,
});

const VOICE_ORDER_SCHEMA = geminiOrderReply(Object.keys(VoiceOrderReply.shape).filter((name) => name !== "items"));

/** What the recording gave the form: the fields both readers share, and notes for the team only. */
export interface VoiceOrder extends OrderRead {
    internal_notes: string;
}

const EMPTY: VoiceOrder = {
    customer_name: "", phone: "", secondary_phone: "", city: "", address: "", notes: "", internal_notes: "",
    payment: "", delivery: "", source: "", items: [],
};

/**
 * Gemini's reply, made safe for the form (orderReadOf): missing or
 * wrong-typed fields are empty, phones are normalised, the governorate,
 * payment, delivery time and source are ones the form offers or empty, and
 * products are lines of the catalogue sent. A reply that is not JSON at all
 * is an error.
 */
export function parseVoiceOrder(reply: string, catalogueSize = 0): VoiceOrder {
    const json: unknown = JSON.parse(reply);
    const parsed = VoiceOrderReply.safeParse(json);
    if (!parsed.success) return EMPTY;
    return { ...orderReadOf(parsed.data, catalogueSize), internal_notes: parsed.data.internal_notes.trim() };
}

/** True when the recording gave the form nothing to fill. */
export function isEmptyVoiceOrder(order: VoiceOrder): boolean {
    return Object.values(order).every((value) => value.length === 0);
}

/** The catalogue a request sent, trimmed to what one listen may carry. Anything malformed counts as none. */
export const VoiceCatalogue = z
    .array(z.string())
    .catch([])
    .transform((lines) => lines.slice(0, ORDER_CATALOGUE_MAX_LINES).map(catalogueLabel));

export async function extractOrderFromVoice(audio: Buffer, mimeType: string, catalogue: readonly string[] = []): Promise<VoiceOrder> {
    return askGemini([promptFor(catalogue), { inlineData: { data: audio.toString("base64"), mimeType } }], {
        read: (reply) => parseVoiceOrder(reply, catalogue.length),
        responseSchema: VOICE_ORDER_SCHEMA,
    });
}
