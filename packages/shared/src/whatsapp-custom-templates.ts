/**
 * A shop's own wording for one of Fermi's three automatic order messages
 * (paid extra, 15,000 IQD; migration 20261126142528_custom_whatsapp_templates).
 *
 * The body is kept in "key form": the shop's text with fields written as
 * {customer_name}, {store_name}… Interakt wants them numbered {{1}} {{2}}… in
 * the order they appear, so the staff copy (numberedTemplateBody) and the send
 * path (customTemplateVariables) both read that order from the same body, and
 * a field used twice is two numbers, as Meta requires.
 *
 * customTemplateProblem holds the same rules, in the same order, as the
 * database's custom_whatsapp_template_problem, which has the last word.
 */
import { WHATSAPP_TEMPLATES, type OrderTemplateType, type WhatsAppCategory } from "./whatsapp-templates";

export type CustomTemplatePurpose = OrderTemplateType;

export const CUSTOM_TEMPLATE_PURPOSES: readonly CustomTemplatePurpose[] = ["confirmation", "reminder", "discount"];

export const CUSTOM_TEMPLATE_FIELDS = [
    "customer_name",
    "store_name",
    "order_number",
    "products",
    "address",
    "phone",
    "total",
    "store_whatsapp",
    "discount",
    "discounted_price",
] as const;
export type CustomTemplateField = (typeof CUSTOM_TEMPLATE_FIELDS)[number];

const ORDER_FIELDS: readonly CustomTemplateField[] = [
    "customer_name",
    "store_name",
    "order_number",
    "products",
    "address",
    "phone",
    "total",
    "store_whatsapp",
];
const DISCOUNT_FIELDS: readonly CustomTemplateField[] = [...ORDER_FIELDS, "discount", "discounted_price"];

/** The fields a message of this kind can fill. */
export function customTemplateFields(purpose: CustomTemplatePurpose): readonly CustomTemplateField[] {
    return purpose === "discount" ? DISCOUNT_FIELDS : ORDER_FIELDS;
}

/** Meta's body limit, in characters. */
export const CUSTOM_TEMPLATE_MAX_CHARS = 1024;

/** Custom templates are registered in Arabic. */
export const CUSTOM_TEMPLATE_LANGUAGE = "ar" as const;

/**
 * The two quick-reply buttons a custom template carries, word for word, so a
 * customer's tap is read the same as on Fermi's message (lib/interakt-inbound).
 */
export const CUSTOM_TEMPLATE_BUTTONS: Readonly<Record<CustomTemplatePurpose, readonly [string, string]>> = {
    confirmation: ["تأكيد الطلب", "إلغاء الطلب"],
    reminder: ["تأكيد الطلب", "إلغاء الطلب"],
    discount: ["تأكيد بالخصم", "لا شكراً"],
};

/** The category staff submit it under: Fermi's own message's. Meta may change it. */
export function customTemplateSubmitCategory(purpose: CustomTemplatePurpose): WhatsAppCategory {
    return WHATSAPP_TEMPLATES[purpose].category;
}

export type CustomTemplateProblem =
    | "empty"
    | "too_long"
    | "unknown_field"
    | "no_store_name"
    | "link"
    | "field_at_edge";

const FIELD = /\{([a-z_]+)\}/g;
const EDGE_SPACE = /^[ \t\r\n]+|[ \t\r\n]+$/g;

/*
 * The link check reads a folded copy of the text, so a link dressed up to slip
 * past it is still a link; custom_whatsapp_template_problem folds the same way,
 * step for step (20261129190805, where each step is explained):
 *   1. NFKC; 2. invisible characters go; 3. look-alike dots become ".";
 *   4. Cyrillic and Greek look-alike letters become Latin; 5. the Arabic words
 *   for dot (نقطة, دوت) become "dot" and كوم "com"; 6. a bracketed dot closes
 *   up; 7. a spoken or spaced dot closes up before a domain ending or before a
 *   word followed by "/"; 8. a dot then a space closes up before an ending
 *   followed by "/" or the end of the text.
 * Endings that are everyday words count only before "/" or the end, and an
 * ending followed by a letter, a digit or "-" is a word, so "polka dot dress",
 * "IQD . Thanks", "S . M . L" and "polka dot co-ord" stay text. A link written
 * some other way still reaches staff review.
 */
const INVISIBLE = /[\u0085\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFE0F\uFEFF]/g;
const DOT_LIKE = /[\u00B7\u0660\u06D4\u06F0\u2027\u2219\u22C5\u3002\u30FB]/g;
const LOOK_ALIKE_FROM =
    "\u0430\u0435\u043E\u0440\u0441\u0443\u0445\u0456\u0458\u0455\u04BB\u051B\u051D\u043A\u0410\u0412\u0415\u041A\u041C\u041D\u041E\u0420\u0421\u0422\u0425\u0423\u0406\u0408\u0405\u03B1\u03BF\u03BD\u03C1\u03C5\u03B9\u03BA\u0391\u0392\u0395\u0396\u0397\u0399\u039A\u039C\u039D\u039F\u03A1\u03A4\u03A5\u03A7";
const LOOK_ALIKE_TO = "aeopcyxijshqwkABEKMHOPCTXYIJSaovpuikABEZHIKMNOPTYX";
const LOOK_ALIKE = new RegExp(`[${LOOK_ALIKE_FROM}]`, "g");
const ARABIC_DOT = /(?<![\u0600-\u06FF])(?:نقطة|دوت)(?![\u0600-\u06FF])/g;
const ARABIC_COM = /(?<![\u0600-\u06FF])كوم(?![\u0600-\u06FF])/g;
const WRAPPED_DOT = /\s*[(\[]\s*(?:\.|dot)\s*[)\]]\s*/gi;
/** Domain endings a spoken or spaced dot joins before. */
const ENDINGS = "com|net|org|info|biz|io|co|me|ai|xyz|ly|gl|gg|cc|ws|tk|ml|ga|cf|gq|tv|ee|gy|gd|iq|sa|ae|kw|qa|bh|om|jo|lb|sy|eg|tr|ir|uk|de|fr|ru|su";
/** Endings that are everyday words: joined only before "/" or the end. */
const WORD_ENDINGS = "app|site|link|page|dev|live|store|shop|online|be|at|to";
const KNOWN_ENDING = String.raw`(?:(?:${ENDINGS})(?:[^a-z0-9_-]|$)|(?:${WORD_ENDINGS})(?:/|$))`;
const WRITTEN_DOT = new RegExp(String.raw`(?:[\s-]+dot[\s-]+|\s+\.\s*)(?=${KNOWN_ENDING}|[a-z]{2,}/)`, "gi");
const DOT_SPACE = new RegExp(String.raw`\.\s+(?=(?:${ENDINGS}|${WORD_ENDINGS})(?:/|$))`, "gi");
const LINK_START = /(https?:\/\/|www\.)/i;
const DOMAIN = /[a-z0-9_\u0370-\u03ff\u0400-\u04ff-]+\.[a-z\u0370-\u03ff\u0400-\u04ff]{2,}/i;
const FIELD_DOMAIN = new RegExp(String.raw`\}\.${KNOWN_ENDING}`, "i");

function hasLink(text: string): boolean {
    const folded = text
        .normalize("NFKC")
        .replace(INVISIBLE, "")
        .replace(DOT_LIKE, ".")
        .replace(LOOK_ALIKE, (letter) => LOOK_ALIKE_TO.charAt(LOOK_ALIKE_FROM.indexOf(letter)))
        .replace(ARABIC_DOT, "dot")
        .replace(ARABIC_COM, "com")
        .replace(WRAPPED_DOT, ".")
        .replace(WRITTEN_DOT, ".")
        .replace(DOT_SPACE, ".");
    return LINK_START.test(folded) || DOMAIN.test(folded) || FIELD_DOMAIN.test(folded);
}

/** The body as the database keeps it: Windows line ends made plain, ends trimmed. */
export function normalizeCustomTemplateBody(body: string): string {
    return body.replace(/\r\n/g, "\n").replace(EDGE_SPACE, "");
}

function isField(purpose: CustomTemplatePurpose, key: string): key is CustomTemplateField {
    return (customTemplateFields(purpose) as readonly string[]).includes(key);
}

/** What is wrong with a shop's text for this message, or null when nothing is. */
export function customTemplateProblem(purpose: CustomTemplatePurpose, body: string): CustomTemplateProblem | null {
    const text = normalizeCustomTemplateBody(body);
    if (text === "") return "empty";
    if ([...text].length > CUSTOM_TEMPLATE_MAX_CHARS) return "too_long";
    for (const match of text.matchAll(FIELD)) {
        if (!isField(purpose, match[1])) return "unknown_field";
    }
    if (/[{}]/.test(text.replace(FIELD, ""))) return "unknown_field";
    if (!text.includes("{store_name}")) return "no_store_name";
    if (hasLink(text)) return "link";
    if (/^\{[a-z_]+\}/.test(text) || /\{[a-z_]+\}$/.test(text)) return "field_at_edge";
    return null;
}

/** The fields in the order Interakt numbers them; a field used twice is listed twice. */
export function customTemplateVariables(body: string): CustomTemplateField[] {
    const fields: CustomTemplateField[] = [];
    for (const match of body.matchAll(FIELD)) {
        const key = match[1];
        if ((CUSTOM_TEMPLATE_FIELDS as readonly string[]).includes(key)) fields.push(key as CustomTemplateField);
    }
    return fields;
}

/** The body as it is typed into Interakt: {{1}}, {{2}}… in order of appearance. */
export function numberedTemplateBody(body: string): string {
    let n = 0;
    return body.replace(FIELD, () => `{{${++n}}}`);
}

/** The body with every field filled, as the customer reads it. */
export function fillCustomTemplate(body: string, values: Readonly<Record<CustomTemplateField, string>>): string {
    return body.replace(FIELD, (whole, key: string) =>
        (CUSTOM_TEMPLATE_FIELDS as readonly string[]).includes(key) ? values[key as CustomTemplateField] : whole,
    );
}

/** A field's name as the shop reads and types it in the editor. */
export type CustomFieldLabels = Readonly<Record<CustomTemplateField, string>>;

/** Key form to the editor's form: {customer_name} becomes {اسم الزبون}. */
export function bodyToLabels(body: string, labels: CustomFieldLabels): string {
    return body.replace(FIELD, (whole, key: string) =>
        (CUSTOM_TEMPLATE_FIELDS as readonly string[]).includes(key) ? `{${labels[key as CustomTemplateField]}}` : whole,
    );
}

/**
 * The editor's form to key form. A {name} that is neither a field's label nor
 * its key is left as typed, so customTemplateProblem reports it.
 */
export function bodyFromLabels(text: string, labels: CustomFieldLabels): string {
    const byLabel = new Map<string, CustomTemplateField>(
        CUSTOM_TEMPLATE_FIELDS.map((key) => [labels[key].trim(), key]),
    );
    return text.replace(/\{([^{}\n]+)\}/g, (whole, inner: string) => {
        const name = inner.trim();
        const key = byLabel.get(name) ?? ((CUSTOM_TEMPLATE_FIELDS as readonly string[]).includes(name) ? name : null);
        return key ? `{${key}}` : whole;
    });
}

/**
 * The tokens the editor shows for each field. The message is Arabic whatever
 * language the app is in, so the tokens are too.
 */
export const CUSTOM_FIELD_TOKENS_AR: CustomFieldLabels = {
    customer_name: "اسم الزبون",
    store_name: "اسم المتجر",
    order_number: "رقم الطلب",
    products: "المنتجات",
    address: "العنوان",
    phone: "رقم الزبون",
    total: "المبلغ",
    store_whatsapp: "واتساب المتجر",
    discount: "نسبة الخصم",
    discounted_price: "السعر بعد الخصم",
};

/**
 * Fermi's own wording of each message in key form (Ali's, 13 Nov; the v3
 * templates in apps/platform/lib/interakt.ts), where a shop's editor starts.
 */
export const FERMI_ORDER_TEMPLATE_BODIES: Readonly<Record<CustomTemplatePurpose, string>> = {
    confirmation: [
        "يا هلا ومرحبا {customer_name} 🌷",
        "وصلنا طلبك من *{store_name}* ✅",
        "",
        "🧾 *تفاصيل طلبك*",
        "🔢 رقم الطلب: {order_number}",
        "🛍️ المنتجات: {products}",
        "📍 العنوان: {address}",
        "📞 الهاتف: {phone}",
        "",
        "💰 *المبلغ الإجمالي: {total}*",
        "",
        "👇 اضغط «تأكيد الطلب» حتى نجهز طلبك ونشحنه.",
        "",
        "ℹ️ هذه رسالة تلقائية من منصة شنايدر لإدارة الطلبات.",
        "💬 للاستفسار تواصل مع متجر *{store_name}* على واتساب {store_whatsapp} وشكراً لثقتك.",
    ].join("\n"),
    reminder: [
        "مرحبا {customer_name} 👋",
        "طلبك من *{store_name}* بعده محجوز باسمك ⏳",
        "",
        "🛍️ المنتجات: {products}",
        "📍 العنوان: {address}",
        "💰 *المبلغ: {total}*",
        "",
        "👇 اضغط «تأكيد الطلب» حتى نشحنه بأقرب وقت.",
        "",
        "ℹ️ هذه رسالة تلقائية من منصة شنايدر لإدارة الطلبات.",
        "💬 للاستفسار تواصل مع متجر *{store_name}* على واتساب {store_whatsapp} وشكراً لثقتك.",
    ].join("\n"),
    discount: [
        "مرحبا {customer_name} 🌟",
        "متجر *{store_name}* حابين يقدمولك خصم إضافي *{discount}* على طلبك 🎁",
        "",
        "🛍️ المنتجات: {products}",
        "💰 السعر الأصلي: {total}",
        "🏷️ *السعر بعد الخصم: {discounted_price}*",
        "",
        "👇 اضغط «تأكيد بالخصم» حتى نجهز طلبك.",
        "",
        "ℹ️ هذه رسالة تلقائية من منصة شنايدر لإدارة الطلبات.",
        "💬 للاستفسار تواصل مع متجر *{store_name}* على واتساب {store_whatsapp} وشكراً لثقتك.",
    ].join("\n"),
};
