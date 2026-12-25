import { z } from "zod";

/*
 * The customer's reply in an Interakt inbound webhook, shared by the legacy
 * endpoint and the per-tenant one. Interakt varies the shape by event, so every
 * field is optional and a field of the wrong type reads as missing instead of
 * failing the whole payload.
 */
const str = z.string().optional().catch(undefined);
const titled = z.object({ title: str }).optional().catch(undefined);

const messageSchema = z.looseObject({
    id: str,
    text: str,
    message: str,
    button_text: str,
    button_title: str,
    button: z.object({ text: str }).optional().catch(undefined),
    button_reply: titled,
    interactive_reply: titled,
    message_content_type: str,
    context: z.object({ callback_data: str, id: str }).optional().catch(undefined),
    meta_data: z.object({ source_data: z.object({ callback_data: str }).optional().catch(undefined) }).optional().catch(undefined),
});

const dataSchema = z.looseObject({
    message: messageSchema.optional().catch(undefined),
    msg: messageSchema.optional().catch(undefined),
    button_text: str,
    button_reply: titled,
    customer: z.object({ phone_number: str, country_code: str }).optional().catch(undefined),
});

const payloadSchema = z.looseObject({
    type: str,
    eventType: str,
    data: dataSchema.optional().catch(undefined),
});

export type InteraktInbound = z.infer<typeof payloadSchema>;
type InboundData = InteraktInbound["data"];

/** Read a parsed JSON body as an inbound payload; anything but an object is empty. */
export function parseInteraktInbound(body: unknown): InteraktInbound {
    const parsed = payloadSchema.safeParse(body);
    return parsed.success ? parsed.data : {};
}

/** Whether an event is a customer writing or pressing a button (not a receipt or an account event). */
export function isCustomerInteraction(webhookType: string): boolean {
    const type = webhookType.toLowerCase();
    return type === "message_received" || type === "message_api_clicked" || type.includes("button") || type.includes("click");
}

/** The button title or text the customer sent, wherever this event put it. */
export function extractResponseText(data: InboundData): string | null {
    if (!data) return null;
    const msg = data.message ?? data.msg ?? {};
    const text =
        msg.button_reply?.title ||
        msg.interactive_reply?.title ||
        msg.button_text ||
        msg.button?.text ||
        msg.button_title ||
        data.button_text ||
        data.button_reply?.title ||
        msg.text ||
        (msg.message && !msg.message.startsWith("[") ? msg.message : undefined);
    return text ? text.trim() : null;
}

/** What a message without words was, as the order's WhatsApp list says it. */
const WORDLESS: Record<string, string> = {
    audio: "رسالة صوتية",
    voice: "رسالة صوتية",
    image: "صورة",
    video: "فيديو",
    document: "ملف",
    location: "موقع",
    sticker: "ملصق",
    contacts: "جهة اتصال",
};

/** A voice note, photo or place the customer sent, named in words; null for anything else. */
export function wordlessMessage(data: InboundData): string | null {
    const kind = (data?.message ?? data?.msg)?.message_content_type?.toLowerCase();
    return (kind && WORDLESS[kind]) || null;
}

/** The order UUID the confirmation template carried. */
export function extractCallbackData(data: InboundData): string | null {
    const msg = data?.message;
    return msg?.context?.callback_data || msg?.meta_data?.source_data?.callback_data || null;
}

/** The ids that can name the message the customer tapped: a click carries it as its own id, a reply as its context's. */
export function tappedMessageIds(data: InboundData): string[] {
    return [data?.message?.context?.id, data?.message?.id].filter((id): id is string => !!id);
}

/** The customer's phone as digits, with its country code. */
export function extractPhone(data: InboundData): string | null {
    const c = data?.customer;
    if (!c?.phone_number) return null;
    let phone = c.phone_number.replace(/\D/g, "");
    if (c.country_code) {
        const cc = c.country_code.replace(/\D/g, "");
        if (!phone.startsWith(cc)) phone = cc + phone;
    }
    return phone || null;
}

const CONFIRM_PATTERNS = ["تأكيد", "تاكيد", "confirm"];
const CANCEL_PATTERNS = ["إلغاء", "الغاء", "cancel"];

/** «تأكيد بالخصم», the discount message's own button: a yes to its price, not only to the order. */
export function acceptsDiscount(text: string): boolean {
    return matchResponse(text) === "confirmed" && text.includes("خصم");
}

/** «أعيدوا التوصيل», the failed-delivery notice's button. */
export function wantsRedelivery(text: string): boolean {
    return text.replace(/[أإآ]/g, "ا").replace(/\s+/g, " ").includes("اعيدوا التوصيل");
}

/** The whole of a short typed yes or no, with an optional «اريد» before it and a «رجاءً» after it. */
const TYPED_CONFIRM = /^(?:نعم )?(?:اريد )?(?:تاكيد|اكد|اكدوا|confirm)(?: الطلب| طلبي)?(?: بالخصم)?(?: رجاء| لو سمحت| من فضلك)?$/;
const TYPED_CANCEL = /^(?:لا )?(?:اريد )?(?:الغاء|الغي|الغوا|الغو|cancel)(?: الطلب| طلبي| تاكيد الطلب)?(?: رجاء| لو سمحت| من فضلك)?$/;

/**
 * The answer a customer typed, only when that is all they wrote. A sentence
 * that merely holds the word can mean the opposite («لا تسوي الغاء اريد
 * الطلب»), so it is null and goes to a person.
 */
export function matchTyped(text: string): "confirmed" | "cancelled" | null {
    const plain = text
        .toLowerCase()
        .replace(/[أإآ]/g, "ا")
        .replace(/[\u064B-\u0652\u0640]/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
    if (TYPED_CANCEL.test(plain)) return "cancelled";
    return TYPED_CONFIRM.test(plain) ? "confirmed" : null;
}

export function matchResponse(text: string): "confirmed" | "cancelled" | null {
    const normalized = text.replace(/\s+/g, " ").trim().toLowerCase();
    // Cancel first: «إلغاء تأكيد الطلب» holds both words and means no.
    if (CANCEL_PATTERNS.some((p) => normalized.includes(p))) return "cancelled";
    if (CONFIRM_PATTERNS.some((p) => normalized.includes(p))) return "confirmed";
    return null;
}
