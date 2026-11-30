import { IRAQ_GOVERNORATES } from "@scheniders/shared";

/**
 * The parts of the Gemini prompt that «احجي الطلب» (lib/voice/order-from-voice.ts)
 * and the chat screenshot (lib/gemini-order-extractor.ts) share, so both
 * readers name the governorate, pick products, and read payment and delivery
 * time by the same rules. `medium` is how the order reached us: "said" out
 * loud, or "written" in a chat.
 */
export type OrderMedium = "said" | "written";

export function cityRule(medium: OrderMedium): string {
    return `- city: the governorate, exactly one of: ${IRAQ_GOVERNORATES.map((g) => g.name).join("، ")}.
  Map a city or area to its governorate (الناصرية = ذي قار، الديوانية = القادسية، الكوت = واسط، العمارة = ميسان، السماوة = المثنى، الحلة = بابل، الرمادي = الأنبار، الموصل = نينوى، تكريت = صلاح الدين، بعقوبة = ديالى، الكرادة = بغداد).
  "" if no place is ${medium}.`;
}

/**
 * What a reader gives as the quantity of a product with no number: "one"
 * piece, or "null" so the form keeps a quantity the merchant set («احجي الطلب»,
 * audit E-08: a product said again without a number used to drop to the 1
 * the model guessed).
 */
export type UnsaidQuantity = "one" | "null";

/** Products only from the numbered list, unsure ones in notes: the list is in the prompt under "The shop's products:". */
export function itemsRule(medium: OrderMedium, unsaid: UnsaidQuantity = "one"): string {
    const quantity = unsaid === "one"
        ? `, with how many (1 if no number is ${medium}).`
        : `. quantity is how many were ${medium}; null when no number is ${medium} for that product (never guess 1).`;
    return `- items: the products ordered, picked from the shop's list below by number${quantity}
  Pick a line only when it clearly matches what was ${medium}, size and colour included. When unsure which line, leave it out and put what was ${medium} in notes.`;
}

export const PAYMENT_RULE = `- payment: "prepaid" if the customer already paid or transferred (مدفوع، محوّل، دافع، واصل الحساب)، "cod" if they pay on delivery (عند الاستلام، كاش وقت التوصيل)، else "".`;

export function deliveryRule(medium: OrderMedium): string {
    return `- delivery: when the customer wants the parcel: "morning" (الصبح، 9 to 12)، "afternoon" (الظهر، 12 to 4)، "evening" (العصر أو المسا، 4 to 8)، or a 24-hour clock time "HH:MM" if an exact hour is ${medium} (الساعة ستة العصر = "18:00")، else "".`;
}

/** The catalogue as numbered lines (the numbers Gemini answers with), or a note that there is none. */
export function catalogueText(catalogue: readonly string[]): string {
    return catalogue.length > 0
        ? catalogue.map((line, index) => `${index + 1}. ${line}`).join("\n")
        : "(this shop has no products listed)";
}
