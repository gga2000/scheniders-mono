import { z } from "zod";
import type { GeminiTicket } from "@/lib/gemini-budget";
import { askGemini, geminiOrderReply } from "@/lib/gemini-order-extractor";
import { catalogueLabel, ORDER_CATALOGUE_MAX_LINES, type CatalogueLine, type VoiceOrderItem } from "@/lib/orders/order-catalogue";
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
${itemsRule("said", "null")}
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
{"customer_name":"","phone":"","secondary_phone":"","city":"","address":"","items":[{"ref":1,"quantity":2},{"ref":3,"quantity":null}],"payment":"","delivery":"","source":"","internal_notes":"","notes":""}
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

// The quantity may be null, so the reply tells "said no number" apart from "said one".
export const VOICE_ORDER_SCHEMA = geminiOrderReply(Object.keys(VoiceOrderReply.shape).filter((name) => name !== "items"), { nullableQuantity: true });

const VoiceItem = z.object({ ref: z.number().int(), quantity: z.number().int().nullable().catch(null) });

/**
 * What the recording gave the form: the fields both readers share, notes for
 * the team only, and the products said with null for a product said without
 * a number (audit E-08), where the screenshot reader counts 1.
 */
export interface VoiceOrder extends Omit<OrderRead, "items"> {
    items: VoiceOrderItem[];
    internal_notes: string;
}

const EMPTY: VoiceOrder = {
    customer_name: "", phone: "", secondary_phone: "", city: "", address: "", notes: "", internal_notes: "",
    payment: "", delivery: "", source: "", items: [],
};

/**
 * The lines picked, each line once with the numbers said for it added up,
 * kept to 1 to 99 pieces; null when no number was said for the line at all.
 */
function itemsOf(said: unknown[], catalogueSize: number): VoiceOrderItem[] {
    const quantities = new Map<number, number | null>();
    for (const entry of said) {
        const item = VoiceItem.safeParse(entry);
        if (!item.success || item.data.ref < 1 || item.data.ref > catalogueSize) continue;
        const before = quantities.get(item.data.ref) ?? null;
        const now = item.data.quantity === null ? null : Math.max(1, item.data.quantity);
        quantities.set(item.data.ref, before === null ? now : before + (now ?? 0));
    }
    return [...quantities].map(([ref, quantity]) => ({ ref, quantity: quantity === null ? null : Math.min(99, quantity) }));
}

/**
 * Gemini's reply, made safe for the form (orderReadOf): missing or
 * wrong-typed fields are empty, phones are normalised, the governorate,
 * payment, delivery time and source are ones the form offers or empty, and
 * products are lines of the catalogue sent, with no quantity for one said
 * without a number (itemsOf). A reply that is not JSON at all is an error.
 */
export function parseVoiceOrder(reply: string, catalogueSize = 0): VoiceOrder {
    const json: unknown = JSON.parse(reply);
    const parsed = VoiceOrderReply.safeParse(json);
    if (!parsed.success) return EMPTY;
    return {
        ...orderReadOf(parsed.data, catalogueSize),
        items: itemsOf(parsed.data.items, catalogueSize),
        internal_notes: parsed.data.internal_notes.trim(),
    };
}

/** True when the recording gave the form nothing to fill. */
export function isEmptyVoiceOrder(order: VoiceOrder): boolean {
    return Object.values(order).every((value) => value.length === 0);
}

/**
 * The product list the browser sent, trimmed to what one request may carry;
 * anything malformed counts as none. It never goes into the prompt (audit
 * N-04: its size, not the recording's, set the bill): the prompt carries the
 * store's own products, read on the server, and this list only numbers the
 * answer for the browser (numberedForBrowser).
 */
export const VoiceCatalogue = z
    .array(z.string())
    .catch([])
    .transform((lines) => lines.slice(0, ORDER_CATALOGUE_MAX_LINES).map(catalogueLabel));

export async function extractOrderFromVoice(ticket: GeminiTicket, audio: Buffer, mimeType: string, catalogue: readonly string[]): Promise<VoiceOrder> {
    return askGemini(ticket, [promptFor(catalogue), { inlineData: { data: audio.toString("base64"), mimeType } }], {
        read: (reply) => parseVoiceOrder(reply, catalogue.length),
        responseSchema: VOICE_ORDER_SCHEMA,
    });
}

/**
 * What heads the line of products heard that the browser's list lacks, in the
 * notes. Arabic like the rest of the notes, which the prompt asks for in Arabic.
 */
const HEARD_PRODUCTS = "منتجات انسمعت:";

/**
 * A voice order read against the store's own products (`catalogue`, the list
 * the prompt carried), numbered on the list the browser sent: the browser
 * adds lines from its own products by those numbers (withVoiceLines). A line
 * is the browser's line with the same text, the second of two same-named
 * lines the browser's second. A product heard that the browser's list does
 * not have (its products are out of date) goes to the notes by name, on a
 * line of its own after HEARD_PRODUCTS, so the merchant still sees it and
 * tells it apart from what was said for the notes. A pasted message heads
 * that line with its own words (lib/orders/order-from-message.ts).
 */
export function numberedForBrowser(order: VoiceOrder, catalogue: readonly CatalogueLine[], browserList: readonly string[], heading = HEARD_PRODUCTS): VoiceOrder {
    const unused = new Map<string, number[]>();
    browserList.forEach((label, index) => {
        const refs = unused.get(label);
        if (refs) refs.push(index + 1);
        else unused.set(label, [index + 1]);
    });
    const browserRef = catalogue.map((line) => unused.get(line.label)?.shift() ?? null);

    const items: VoiceOrderItem[] = [];
    const unlisted: string[] = [];
    for (const { ref, quantity } of order.items) {
        const line = catalogue[ref - 1];
        if (!line) continue;
        const at = browserRef[ref - 1];
        if (at) items.push({ ref: at, quantity });
        else unlisted.push(quantity === null ? line.label : `${line.label} × ${quantity}`);
    }
    if (unlisted.length === 0) return { ...order, items };
    const heard = `${heading} ${unlisted.join("، ")}`;
    const said = order.notes.trim();
    return { ...order, items, notes: said.length === 0 ? heard : `${said}\n${heard}` };
}
