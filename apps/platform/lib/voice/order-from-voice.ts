import { SchemaType, type ResponseSchema } from "@google/generative-ai";
import { z } from "zod";
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import { askGemini } from "@/lib/gemini-order-extractor";
import type { GeminiTicket } from "@/lib/gemini-budget";
import { findExactGovernorate } from "@/lib/address-validator";
import { normalizeIraqiPhone } from "@/lib/order-utils";
import { DeliverySlotSchema, type DeliverySlot } from "@/lib/orders/delivery-slot";
import { VOICE_CATALOGUE_MAX_LINES, voiceCatalogueLabel } from "@/lib/voice/voice-order-limits";

/**
 * «احجي الطلب»: the merchant says the order out loud on New Order, Gemini
 * listens to the recording and the form fills itself. The merchant still
 * checks it and presses save; nothing here writes an order.
 */

/** The order sources New Order offers as chips. */
export const VOICE_ORDER_SOURCES = ["whatsapp", "meta", "tiktok", "shop", "other"] as const;
export type VoiceOrderSource = (typeof VOICE_ORDER_SOURCES)[number];

function promptFor(catalogue: readonly string[]): string {
    const products = catalogue.length > 0
        ? catalogue.map((line, index) => `${index + 1}. ${line}`).join("\n")
        : "(this shop has no products listed)";
    return `
You are listening to an Iraqi shop owner saying a customer's delivery order out loud, in Iraqi Arabic (sometimes mixed with English words).
Write down only what they say about the order.

Fields:
- customer_name: the customer's name as said, in Arabic letters (or Latin if said as a username).
- phone: the customer's phone. Iraqi mobiles are 11 digits starting 07. People say them digit by digit or in groups ("صفر سبعة سبعة صفر", "سبعمية وسبعين", "double seven"). Write Latin digits only, like 07701234567.
- secondary_phone: a second phone if one is said, same format, else "".
- city: the governorate, exactly one of: ${IRAQ_GOVERNORATES.map((g) => g.name).join("، ")}.
  Map a city or area to its governorate (الناصرية = ذي قار، الديوانية = القادسية، الكوت = واسط، العمارة = ميسان، السماوة = المثنى، الحلة = بابل، الرمادي = الأنبار، الموصل = نينوى، تكريت = صلاح الدين، بعقوبة = ديالى، الكرادة = بغداد).
  "" if no place is said.
- address: the rest of the location (district, street, nearest landmark), in Arabic, without the governorate name.
- items: the products ordered, picked from the shop's list below by number. quantity is how many were said; null when no number is said for that product (never guess 1).
  Pick a line only when it clearly matches what was said, size and colour included. When unsure which line, leave it out and put what was said in notes.
- payment: "prepaid" if the customer already paid or transferred (مدفوع، محوّل، دافع، واصل الحساب)، "cod" if they pay on delivery (عند الاستلام، كاش وقت التوصيل)، else "".
- delivery: when the customer wants the parcel: "morning" (الصبح، 9 to 12)، "afternoon" (الظهر، 12 to 4)، "evening" (العصر أو المسا، 4 to 8)، or a 24-hour clock time "HH:MM" if an exact hour is said (الساعة ستة العصر = "18:00")، else "".
- source: where the order came from, only if said: "whatsapp" (واتساب)، "meta" (فيسبوك، انستا، ماسنجر)، "tiktok" (تيك توك)، "shop" (من المحل، حضوري)، "other" (any other place)، else "".
- internal_notes: what they say is for the team only, not for the customer or the invoice (ملاحظة داخلية، للموظفين، لا تكتبها بالفاتورة)، short, in Arabic, else "".
- notes: anything else said about the order (pieces or products not in the list, sizes, colours, when to call), short, in Arabic, the way it was said. Not what already went into the fields above.

The shop's products:
${products}

Never guess or invent: a field that was not said is "" (items: []).
If the recording has no speech, every field is "" and items is [].
Reply ONLY with JSON, no markdown:
{"customer_name":"","phone":"","secondary_phone":"","city":"","address":"","items":[{"ref":1,"quantity":2},{"ref":3,"quantity":null}],"payment":"","delivery":"","source":"","internal_notes":"","notes":""}
`;
}

const field = z.string().catch("");

const VoiceOrderReply = z.object({
    customer_name: field,
    phone: field,
    secondary_phone: field,
    city: field,
    address: field,
    payment: field,
    delivery: field,
    source: field,
    internal_notes: field,
    notes: field,
    items: z.array(z.unknown()).catch([]),
});

const TEXT_FIELDS = Object.keys(VoiceOrderReply.shape).filter((name) => name !== "items");

const VOICE_ORDER_SCHEMA: ResponseSchema = {
    type: SchemaType.OBJECT,
    properties: {
        ...Object.fromEntries(TEXT_FIELDS.map((name) => [name, { type: SchemaType.STRING }])),
        items: {
            type: SchemaType.ARRAY,
            items: {
                type: SchemaType.OBJECT,
                // Always present, null when no number was said, so the
                // reply tells "said no number" apart from "said one".
                properties: { ref: { type: SchemaType.INTEGER }, quantity: { type: SchemaType.INTEGER, nullable: true } },
                required: ["ref", "quantity"],
            },
        },
    },
    required: [...TEXT_FIELDS, "items"],
};

const VoiceItem = z.object({ ref: z.number().int(), quantity: z.number().int().nullable().catch(null) });

/** A product said, as a line of the catalogue the recording came with (counted from 1). */
export interface VoiceOrderItem {
    ref: number;
    /** How many were said; null when no number was said (audit E-08: the form then keeps its own). */
    quantity: number | null;
}

export interface VoiceOrder {
    customer_name: string;
    phone: string;
    secondary_phone: string;
    city: string;
    address: string;
    notes: string;
    internal_notes: string;
    payment: "cod" | "prepaid" | "";
    delivery: DeliverySlot | "";
    source: VoiceOrderSource | "";
    items: VoiceOrderItem[];
}

const EMPTY: VoiceOrder = {
    customer_name: "", phone: "", secondary_phone: "", city: "", address: "", notes: "", internal_notes: "",
    payment: "", delivery: "", source: "", items: [],
};

/** "6:00" and "18:00" as the form stores them; anything else is no time. */
function deliveryOf(said: string): DeliverySlot | "" {
    const value = said.trim().replace(/^(\d):/, "0$1:");
    const parsed = DeliverySlotSchema.safeParse(value);
    return parsed.success ? parsed.data : "";
}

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
 * Gemini's reply, made safe for the form: missing or wrong-typed fields are
 * empty, phones are normalised, the governorate, payment, delivery time and
 * source are ones the form offers or empty, and products are lines of the
 * catalogue sent. A reply that is not JSON at all is an error.
 */
export function parseVoiceOrder(reply: string, catalogueSize = 0): VoiceOrder {
    const json: unknown = JSON.parse(reply);
    const parsed = VoiceOrderReply.safeParse(json);
    if (!parsed.success) return EMPTY;
    const order = parsed.data;
    const payment = order.payment.trim();
    const source = order.source.trim();
    return {
        customer_name: order.customer_name.trim(),
        phone: normalizeIraqiPhone(order.phone),
        secondary_phone: normalizeIraqiPhone(order.secondary_phone),
        city: findExactGovernorate(order.city)?.nameAr ?? "",
        address: order.address.trim(),
        notes: order.notes.trim(),
        internal_notes: order.internal_notes.trim(),
        payment: payment === "cod" || payment === "prepaid" ? payment : "",
        delivery: deliveryOf(order.delivery),
        source: VOICE_ORDER_SOURCES.find((known) => known === source) ?? "",
        items: itemsOf(order.items, catalogueSize),
    };
}

/** True when the recording gave the form nothing to fill. */
export function isEmptyVoiceOrder(order: VoiceOrder): boolean {
    return Object.values(order).every((value) => value.length === 0);
}

/** The catalogue a request sent, trimmed to what one listen may carry. Anything malformed counts as none. */
export const VoiceCatalogue = z
    .array(z.string())
    .catch([])
    .transform((lines) => lines.slice(0, VOICE_CATALOGUE_MAX_LINES).map(voiceCatalogueLabel));

export async function extractOrderFromVoice(ticket: GeminiTicket, audio: Buffer, mimeType: string, catalogue: readonly string[]): Promise<VoiceOrder> {
    return askGemini(ticket, [promptFor(catalogue), { inlineData: { data: audio.toString("base64"), mimeType } }], {
        read: (reply) => parseVoiceOrder(reply, catalogue.length),
        responseSchema: VOICE_ORDER_SCHEMA,
    });
}
