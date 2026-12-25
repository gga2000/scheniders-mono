/**
 * "Dispatch" shipping label, 80 x 120 mm, for thermal printers.
 *
 * Built for the courier's two-second read: destination city in a reversed
 * band, the shop's warning tape (up to three warnings it picked), its parcel
 * rule box, the customer card (name, main phone, backup phone) beside the cash
 * box, the address, then the product list with the shop's own line beside it.
 * The QR at the top is the only code. Refunds and replacements get their own
 * look: no tape, no rule box, and the two steps (take back, hand over / pay)
 * as the largest thing on the label. Black only: a thermal head cannot print grey.
 *
 * Every piece of order text is escaped: the label is written into a
 * same-origin print window, so raw customer input would run as page markup.
 */
import type { Order } from "@/lib/supabase";
import { getBaseOrderId } from "@/lib/utils";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { orderItemLabel } from "@/lib/orders/item-label";
import { foldOrderLines, foldedSizesText } from "@/lib/orders/fold-lines";
import { computeCodAmount, computeRefundPayout, courierAmount } from "@/lib/order-money";
import { qrSvg } from "@/lib/print-codes";
import { escapeHtml } from "@/lib/html-escape";
import { FERMI_WORDMARK_SVG, PRIME_LOGO_SVG } from "@/lib/label-brand";
import type { AfterSalePickup } from "@/lib/after-sale/pickups";
import { deliverySlotParts, formatDeliverySlot, parseDeliverySlot, type DeliverySlot } from "@/lib/orders/delivery-slot";
import { deliveryContact, isGiftDelivery, lineQuantityText, soldBy } from "@scheniders/shared";

const WARNING_SIGN = `<svg viewBox="0 0 24 22" class="dl-ico" aria-hidden="true"><path d="M12 1.2 23 20.8H1z" fill="#000"/><path d="M12 4.6 19.9 18.8H4.1z" fill="#fff"/><rect x="10.7" y="8.4" width="2.6" height="6" rx=".6" fill="#000"/><rect x="10.7" y="15.6" width="2.6" height="2.4" rx=".6" fill="#000"/></svg>`;
const GLASS_SIGN = `<svg viewBox="0 0 20 24" class="dl-ico" aria-hidden="true"><path d="M3 1h14l-.6 6.2c-.4 4-3 6.4-6.4 6.6-3.4-.2-6-2.6-6.4-6.6z" fill="#000"/><path d="M10.6 1.6 8.8 5.4l2.4 1.6-2 4.2" fill="none" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/><rect x="9" y="13.4" width="2" height="7" fill="#000"/><rect x="5" y="20.4" width="10" height="2.2" rx=".8" fill="#000"/></svg>`;
// Arrows point the way the goods move: out of the courier's hands, or back into them.
// The "no entry" sign: a solid disc with a white bar, the plainest "forbidden" a thermal head can print.
const NO_OPEN_SIGN = `<svg viewBox="0 0 24 24" class="dl-ico" aria-hidden="true"><circle cx="12" cy="12" r="11.6" fill="#000"/><rect x="4.4" y="9.7" width="15.2" height="4.6" rx=".9" fill="#fff"/></svg>`;
// Line icons for the warnings and rules a shop picks; currentColor so they print black on white and white on black.
const lineIcon = (body: string, cls = "dl-ico"): string =>
    `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
// Into the courier's hands (take back), out of them (hand over), and the two trip kinds.
const TAKE_SIGN = lineIcon('<path d="M21 12H8M13 6l-6 6 6 6"/><path d="M3 4v16"/>', "dl-ai");
const GIVE_SIGN = lineIcon('<path d="M3 12h13M11 6l6 6-6 6"/><path d="M21 4v16"/>', "dl-ai");
const SWAP_SIGN = lineIcon('<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>', "dl-ki");
const RETURN_SIGN = lineIcon('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-4"/>', "dl-ki");
const PHONE_SIGN = `<svg viewBox="0 0 24 24" class="dl-pi" aria-hidden="true"><path d="M6.6 2.5 9.4 2l1.6 4.6-2.2 1.5a11 11 0 0 0 7.1 7.1l1.5-2.2L22 14.6l-.5 2.8c-.2 1.1-1.2 1.9-2.3 1.8C10.6 18.6 5.4 13.4 4.8 4.8c-.1-1.1.7-2.1 1.8-2.3z" fill="#000"/></svg>`;

/** Iraqi mobile numbers as 0782 700 8326; anything else is left as digits. */
export function formatLabelPhone(phone: string | null | undefined): string {
    if (!phone) return "";
    let digits = phone.replace(/\D/g, "");
    if (digits.startsWith("964")) digits = "0" + digits.slice(3);
    if (digits.length === 10 && digits.startsWith("7")) digits = "0" + digits;
    if (digits.length === 11 && digits.startsWith("07")) {
        return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
    }
    return digits;
}

/** Order time in Baghdad on a 12-hour clock, as 30.10.2026 · 8:46 AM. */
export function formatLabelDate(iso: string): string {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Baghdad",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hourCycle: "h12",
    }).formatToParts(new Date(iso));
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
    const period = get("dayPeriod").toLowerCase().startsWith("p") ? "PM" : "AM";
    return `${get("day")}.${get("month")}.${get("year")} · ${get("hour")}:${get("minute")} ${period}`;
}

const amountFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** What the courier does with cash at the door. */
export type CashDirection = "collect" | "pay" | "prepaid";

/** What the courier does with cash at the door, and how much (always positive). */
export function doorCash(order: Order): { direction: CashDirection; amount: number } {
    if (order.is_return) return { direction: "pay", amount: computeRefundPayout(order) };
    if (order.is_replacement) {
        const signed = courierAmount(order);
        return { direction: signed >= 0 ? "collect" : "pay", amount: Math.abs(signed) };
    }
    const amount = computeCodAmount(order);
    return { direction: amount === 0 ? "prepaid" : "collect", amount };
}

const CASH_LABEL: Record<CashDirection, string> = {
    collect: "استلم نقداً",
    pay: "ادفع للزبون",
    prepaid: "مدفوع مسبقاً",
};

/** The label's cash box: the instruction in Arabic and the amount. */
export function labelCash(order: Order): { label: string; amount: number } {
    const { direction, amount } = doorCash(order);
    return { label: CASH_LABEL[direction], amount };
}

const DENSE_NAME_CHARS = 24;
const DENSE_ADDRESS_CHARS = 70;
/** From here a customer name and an address take a second line at the roomy size. */
const TWO_LINE_NAME_CHARS = 16;
const TWO_LINE_ADDRESS_CHARS = 40;
/** The most optional blocks a label can print and still give each product name two lines, for 1, 2, 3 and 4 lines of products. */
const TWO_LINE_ROOM = [4, 2, 0, 0];

/**
 * The receipt number printed on the label, digits only: the same number the
 * courier file sends (lib/shipping/courier-sheets.ts), so the courier's
 * system and the label agree. RTN-4030-1 / RPL-4030-1 print as 4030.
 */
export function labelReceiptNumber(orderId: string): string {
    const clean = orderId.replace(/^CHK-/, "");
    const afterSale = clean.match(/^(?:RTN|RPL)-(\d+)/);
    return afterSale ? afterSale[1] : getBaseOrderId(clean);
}

/** Who the label is addressed to: the receiver of a gift, or the customer. */
export function labelName(order: Order): string {
    return deliveryContact(order).name;
}

/** Warnings a shop can put on its tape (Settings > Label), at most three, in the order picked. */
export const LABEL_WARNINGS = {
    glass: { words: "قابل للكسر", icon: GLASS_SIGN },
    cool: { words: "بمكان بارد", icon: lineIcon('<path d="M9 14.2V4.5a2.5 2.5 0 0 1 5 0v9.7a4.5 4.5 0 1 1-5 0z"/><path d="M11.5 9v6.5" stroke-width="3"/><path d="M20 3v7M17 4.8l6 3.4M17 8.2l6-3.4" stroke-width="1.8"/>') },
    up: { words: "هذا الوجه لفوك", icon: lineIcon('<path d="M7 19V4M3.5 7.5 7 4l3.5 3.5M17 19V4M13.5 7.5 17 4l3.5 3.5M2.5 22h19"/>') },
    dry: { words: "بعيد عن المي", icon: lineIcon('<path d="M2 12a10 10 0 0 1 20 0z"/><path d="M12 12v7a2 2 0 0 0 4 0"/><path d="M12 2v1"/>') },
    liquid: { words: "بيه سوائل", icon: lineIcon('<path d="M12 21.5a6.5 6.5 0 0 0 6.5-6.5c0-1.9-.9-3.6-2.8-5.1S12.5 6.3 12 3c-.5 3.3-1.8 5.4-3.7 6.9S5.5 13.1 5.5 15a6.5 6.5 0 0 0 6.5 6.5z"/>') },
    stack: { words: "لا تحط شي فوكه", icon: lineIcon('<rect x="4" y="13" width="16" height="8"/><path d="M12 2v8M8.5 6.5 12 10l3.5-3.5"/><path d="M2.5 2.5l19 19" stroke-width="2.8"/>') },
    fast: { words: "يخرب بسرعة", icon: lineIcon('<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.8 2.2"/>') },
    battery: { words: "بيه بطارية", icon: lineIcon('<rect x="2" y="7" width="17" height="10" rx="1.5"/><path d="M22 10.5v3"/><path d="M11.5 8.8 8.7 12.4h3.8L9.8 15.8"/>') },
    heavy: { words: "ثقيل", icon: lineIcon('<path d="M6.5 9h11l3 12h-17z"/><circle cx="12" cy="5.5" r="2.5"/>') },
    own: { words: "", icon: WARNING_SIGN },
} as const;
export type LabelWarningKey = keyof typeof LABEL_WARNINGS;
export const LABEL_WARNING_KEYS = Object.keys(LABEL_WARNINGS) as LabelWarningKey[];
export const LABEL_MAX_WARNINGS = 3;

/** The parcel rule a shop can print in its box, with the words it starts from. */
export const LABEL_RULES = {
    noopen: { icon: NO_OPEN_SIGN, text: "يمنع فتح الطرد منعاً باتاً", subtext: "" },
    check: { icon: lineIcon('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), text: "يُسمح بالفحص قبل الدفع", subtext: "يفتحه الزبون قدام المندوب، وإذا بيه شي يرجعه" },
    tryon: { icon: lineIcon('<path d="M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0z"/>'), text: "يُسمح بالقياس", subtext: "القياس قدام المندوب، وإذا ما ناسب يرجع وياه" },
    pay: { icon: lineIcon('<rect x="2" y="6" width="20" height="12" rx="1.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>'), text: "الدفع قبل الفتح", subtext: "بعد الدفع يكدر يفتحه ويتصل بينا إذا بيه شي" },
    own: { icon: lineIcon('<path d="M15.5 4.5l4 4L8 20H4v-4z"/><path d="M13 7l4 4"/>'), text: "", subtext: "" },
} as const;
export type LabelRuleKind = keyof typeof LABEL_RULES;
export const LABEL_RULE_KINDS = Object.keys(LABEL_RULES) as LabelRuleKind[];

/** Product lines the label lists before the last line turns into «+N منتج ثاني» (the pull list has them all). */
export const LABEL_LIST_MAX = 6;

export interface DispatchLabelOptions {
    /** Pickup lines of a refund or replacement order, when it has them. */
    pickup?: AfterSalePickup;
    /** Courier logo beside the order number; a custom URL replaces the built-in Prime mark. */
    courierLogo?: { show: boolean; url?: string };
    /** The warnings on the tape, at most three; none = no tape. Never on a refund or replacement. */
    warnings?: readonly LabelWarningKey[];
    /** The shop's own words for the "own" warning. */
    ownWarning?: string;
    /** The rule box (do not open, check before paying, ...); null = no box. Never on a refund or replacement. */
    rule?: { kind: LabelRuleKind; text: string; subtext: string } | null;
    /** The shop's own words to its customer, above the footer when the label has room for them; empty = none. */
    customerNote?: string;
    /** The shop's name and support number beside the product list; null = the shop line is off. */
    shop?: { name: string; phone: string } | null;
    /** The shop's logo in its line; the image itself comes from the document's stylesheet (shippingLabelsDocument). */
    shopLogo?: boolean;
    /** This label's place in the print run; a run of one prints no place. */
    run?: { n: number; of: number };
    /** Which box of the order this label goes on, when the order ships in more than one (orders.parcel_count). */
    box?: { n: number; of: number };
}

/** «عسل × 1.5 كغم» for a line sold by an amount, «قميص × 2» for pieces, the bare name for one piece. */
const itemList = (items: { name: string; qty: number; amount?: string | null }[]): string =>
    items.map((i) => `${escapeHtml(i.name)}${i.amount ? ` × ${escapeHtml(i.amount)}` : i.qty > 1 ? ` × ${i.qty}` : ""}`).join("، ");

/** The words a shop starts from for its rule box. */
export const LABEL_NO_OPEN_TEXT = LABEL_RULES.noopen.text;
/** The tape words when glass is the shop's only warning, as labels printed before warnings could be picked. */
export const LABEL_FRAGILE_TEXT = "قابل للكسر · يُحمل بعناية";

/** Longest words the shop can put on the label (Settings > Label), so each block keeps its lines. */
export const LABEL_TEXT_LIMITS = { noOpenText: 40, noOpenSubtext: 60, customerNote: 55, ownWarning: 18 } as const;

/** The line under the Fermi mark at the bottom of every label. */
export const LABEL_FOOTER_TEXT = "نظام إدارة الطلبات";

function warningTape(keys: readonly LabelWarningKey[], ownWarning: string): string {
    const shown = keys.filter((k) => k !== "own" || ownWarning.trim()).slice(0, LABEL_MAX_WARNINGS);
    if (shown.length === 0) return "";
    // Glass alone keeps the tape every shop already prints.
    if (shown.length === 1 && shown[0] === "glass") {
        return `<div class="dl-tape"><div class="dl-tape-in">${WARNING_SIGN}<span>${LABEL_FRAGILE_TEXT}</span>${GLASS_SIGN}</div></div>`;
    }
    const parts = shown.map((k) => {
        const words = k === "own" ? escapeHtml(ownWarning.trim()) : LABEL_WARNINGS[k].words;
        return `<span class="dl-w">${LABEL_WARNINGS[k].icon}<b>${words}</b></span>`;
    });
    return `<div class="dl-tape dl-tape-n"><div class="dl-tape-in">${parts.join('<i class="dl-sep"></i>')}</div></div>`;
}

function ruleBox(rule: { kind: LabelRuleKind; text: string; subtext: string }): string {
    if (!rule.text.trim()) return "";
    const sub = rule.subtext.trim();
    return `<div class="dl-seal">${LABEL_RULES[rule.kind].icon}<div class="dl-seal-t"><b>${escapeHtml(rule.text)}</b>${sub ? `<span>${escapeHtml(sub)}</span>` : ""}</div></div>`;
}

/** The shop's line: name over its support number, its logo (or first letter) at the far side. */
function shopLine(shop: { name: string; phone: string }, logo: boolean): string {
    const phone = formatLabelPhone(shop.phone);
    const mark = logo
        ? `<span class="dl-shop" role="img" aria-label="logo"></span>`
        : `<span class="dl-mono">${escapeHtml(Array.from(shop.name.trim())[0] ?? "")}</span>`;
    return `<div class="dl-shopc"><div class="dl-si"><b>${escapeHtml(shop.name)}</b>${phone ? `<span class="dl-sp">${PHONE_SIGN}<span class="dl-num">${escapeHtml(phone)}</span></span>` : ""}</div>${mark}</div>`;
}

interface LabelLine {
    name: string;
    quantity: number;
    variant_name?: string | null;
    product_id?: string | null;
    box_pieces?: readonly unknown[] | null;
    gift_wrap?: boolean | null;
    is_open_box?: boolean | null;
    note?: string | null;
    unit?: string | null;
    unit_step?: number | string | null;
}

/** One row per product: count, name, its sizes in a box that is never cut, and the packer's marks. */
function productRows(items: readonly LabelLine[]): { rows: string[]; lines: number } {
    const entries = foldOrderLines(items);
    const shown = entries.length > LABEL_LIST_MAX ? entries.slice(0, LABEL_LIST_MAX - 1) : entries;
    const rows = shown.map((entry) => {
        const first = entry.lines[0];
        // A size is boxed (never cut) whether the line folded with others or stands alone.
        const size = entry.sizes.length > 0 ? foldedSizesText(entry.sizes) : (first.variant_name?.trim() ?? "");
        const name = size ? entry.name : orderItemLabel(first);
        const sizes = size ? `<em class="dl-sz">${escapeHtml(size)}</em>` : "";
        const marks = `${first.gift_wrap === true ? "<i>هدية</i>" : ""}${first.is_open_box === true ? "<i>اوبن بوكس</i>" : ""}`;
        // The shop's note on this line (a line with a note never folds) goes right under it, for the packer.
        const note = first.note?.trim() ? `<div class="dl-in">${NOTE_SIGN}<span>${escapeHtml(first.note.trim())}</span></div>` : "";
        // A line sold by an amount prints it («1.5 كغم») in the count box; it never folds with others.
        const count = soldBy(first) ? escapeHtml(lineQuantityText(first)) : String(entry.quantity);
        const row = `<div class="dl-it"><b class="dl-q${soldBy(first) ? " dl-qa" : ""}">${count}</b><span class="dl-n">${escapeHtml(name)}</span>${sizes}${marks}</div>`;
        // Row and note stay one cell, so in two columns the note sits under its own product.
        return note ? `<div class="dl-ib">${row}${note}</div>` : row;
    });
    if (shown.length < entries.length) rows.push(`<div class="dl-it dl-more"><span class="dl-n">+${entries.length - shown.length} منتج ثاني</span></div>`);
    const notes = shown.filter((entry) => entry.lines[0].note?.trim()).length;
    return { rows, lines: rows.length + notes };
}

/**
 * The refund / replacement steps, largest on the label: first what the courier
 * takes back (black row), then what they hand over, or the money they pay.
 * On a refund `order.items` are the items coming back; on a replacement they
 * are the new items going out, and the old ones come from the pickup lines.
 */
function afterSaleSteps(order: Order, items: { name: string; qty: number; amount: string | null }[], pickup: AfterSalePickup | undefined, payout: number): string {
    const isRefund = Boolean(order.is_return);
    const back = pickup ? pickup.items : isRefund ? items : null;
    const backText = back === null ? "المنتج القديم (حسب الطلب الأصلي)" : back.length === 0 ? "لا شيء، الزبون يحتفظ بالمنتج" : itemList(back);
    const step = (cls: string, icon: string, verb: string, value: string) =>
        `<div class="dl-step ${cls}"><span class="dl-step-k">${icon}<b>${verb}</b></span><span class="dl-step-v">${value}</span></div>`;
    const take = step("dl-take", TAKE_SIGN, "استلم من الزبون", backText);
    const give = isRefund
        ? payout > 0
            ? step("dl-give", GIVE_SIGN, "ادفع للزبون", `<span class="dl-money">${amountFormat.format(payout)}</span> <small>دينار</small>`)
            : ""
        : step("dl-give", GIVE_SIGN, "سلّم للزبون", itemList(items) || "—");
    return `<div class="dl-steps">${take}${give}</div>`;
}

/**
 * An order the merchant already handed to another courier (Al-Waseet by API, or
 * an export file named for a courier) must not carry the Prime mark.
 */
function leftWithOtherCourier(order: Order): boolean {
    if (order.delivery_company === "waseet") return true;
    return Boolean(order.courier_name?.trim()) && order.delivery_company !== "prime";
}

function dispatchSlotPill(slot: DeliverySlot, stacked: boolean): string {
    if (!stacked) return `<span class="dl-slot"><small>وقت التوصيل</small><b>${escapeHtml(formatDeliverySlot(slot, "ar"))}</b></span>`;
    const { name, time } = deliverySlotParts(slot, "ar");
    return `<span class="dl-slot"><small>${escapeHtml(name || "الساعة")}</small><b>${escapeHtml(time)}</b></span>`;
}

const NOTE_SIGN = `<svg viewBox="0 0 24 24" class="dl-ni" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5v8a3 3 0 0 0 3 3h7"/><path d="m15 12 4 4-4 4"/></svg>`;

// An open carton: the order's box count, beside the run place.
const BOX_SIGN = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><path d="M3 8.5 12 4l9 4.5v9L12 22l-9-4.5z"/><path d="M3 8.5 12 13l9-4.5M12 13v9"/></svg>`;

const RUN_ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m11 6-6 6 6 6"/></svg>`;

export function generateDispatchLabelHTML(order: Order, options: DispatchLabelOptions = {}): string {
    const afterSale = Boolean(order.is_return || order.is_replacement);
    const id = labelReceiptNumber(order.order_id);
    const door = doorCash(order);
    const cash = { label: CASH_LABEL[door.direction], amount: door.amount };
    const payOut = door.direction === "pay";
    // A gift parcel never prints its price: the recipient sees the label, and the
    // courier reads the amount to collect from the delivery company's app.
    const giftBox = Boolean(order.is_gift) && !afterSale;
    // A gift is addressed to its receiver. The sender's number never goes on
    // the parcel (they may have asked to stay anonymous); the courier has it
    // as the second number in the delivery company's app.
    const giftTo = giftBox && isGiftDelivery(order);
    const contact = deliveryContact(order);
    const altPhone = giftTo ? "" : order.secondary_phone;
    const merged = mergeOrderItems(order.items);
    // The after-sale steps name lines in one sentence; a wrapped line says so there too.
    const items = merged.map((i) => ({
        name: i.gift_wrap === true ? `${orderItemLabel(i)} · تغليف هدية` : orderItemLabel(i),
        qty: i.quantity,
        amount: soldBy(i) ? lineQuantityText(i) : null,
    }));
    const e = (value: string | null | undefined) => escapeHtml(value ?? "");
    const courierLogo = !options.courierLogo?.show || leftWithOtherCourier(order)
        ? ""
        : options.courierLogo.url
          ? `<img class="dl-courier" src="${e(options.courierLogo.url)}" alt="">`
          : `<span class="dl-courier dl-prime" role="img" aria-label="Prime"></span>`;

    const original = options.pickup?.originalOrderNumber;
    const kindPill = afterSale
        ? `<span class="dl-kind">${order.is_return ? RETURN_SIGN : SWAP_SIGN}<b>${order.is_return ? "استرجاع" : "استبدال"}</b>${original ? `<small>عن <bdi dir="ltr">#${e(original)}</bdi></small>` : ""}</span>`
        : "";
    // The agreed delivery time rides in the destination bar, so it costs no label height.
    const slot = parseDeliverySlot(order.delivery_slot);
    // Beside an after-sale pill the slot stacks its window name over the hours, so the city keeps its room.
    const slotPill = slot ? dispatchSlotPill(slot, Boolean(kindPill)) : "";
    // Notes never get cut mid-line: each long block above them takes a line off their clamp.
    const noteLines = Math.max(
        1,
        (afterSale ? 3 : 2) -
            Number(contact.name.length > DENSE_NAME_CHARS) -
            Number((order.address_details ?? "").length > DENSE_ADDRESS_CHARS) -
            Number(Boolean(order.is_replacement)),
    );

    const shop = options.shop && options.shop.name.trim() ? shopLine(options.shop, Boolean(options.shopLogo)) : "";
    const list = afterSale ? null : productRows(merged);
    // From five rows the list goes two columns, with the shop's line under it on one row.
    const many = Boolean(list && list.lines > 4);
    // Long orders switch to a tighter type scale so nothing is cut.
    // A rule box whose two lines wrap (a mixed parcel names the other product) takes a line more.
    const longRule = !afterSale && Boolean(options.rule && options.rule.text.length + options.rule.subtext.length > 44);
    const dense =
        afterSale ||
        many ||
        longRule ||
        Boolean(list && list.lines > 3) ||
        Boolean(order.notes) ||
        contact.name.length > DENSE_NAME_CHARS ||
        (order.address_details ?? "").length > DENSE_ADDRESS_CHARS;
    // An order with every long block on it gets one step tighter still, so the footer stays on the paper.
    const crowded =
        dense &&
        [
            !afterSale && (options.warnings ?? []).length > 0,
            !afterSale && Boolean(options.rule),
            Boolean(order.notes),
            contact.name.length > DENSE_NAME_CHARS,
            (order.address_details ?? "").length > DENSE_ADDRESS_CHARS,
            Boolean(list && list.lines > 2),
        ].filter(Boolean).length >= 4;
    // A product name cut short sends the packer back to the screen, so names get a second line while the label has room.
    const optionalBlocks = [
        (options.warnings ?? []).length > 0,
        Boolean(options.rule),
        Boolean(order.notes),
        Boolean(altPhone),
        Boolean(options.customerNote),
        contact.name.length > TWO_LINE_NAME_CHARS,
        (order.address_details ?? "").length > TWO_LINE_ADDRESS_CHARS,
    ].filter(Boolean).length;
    const twoLineNames = Boolean(list && optionalBlocks <= (TWO_LINE_ROOM[list.lines - 1] ?? -1));
    // The shop's note sits above the footer, on parcels handed to the customer.
    const note = options.customerNote && !order.is_return ? `<div class="dl-cnote">${e(options.customerNote)}</div>` : "";
    const oidSize = id.length > 11 ? " dl-oid-long" : id.length > 9 ? " dl-oid-mid" : "";
    const run = options.run && options.run.of > 1
        ? `<span class="dl-run"><b>${options.run.n}</b>${RUN_ARROW}<b>${options.run.of}</b></span>`
        : "";
    // One order in several boxes: every box carries the same QR, and says which box it is, so none is left behind.
    const box = options.box && options.box.of > 1
        ? `<span class="dl-box">${BOX_SIGN}<b>${options.box.n}</b><small>من</small><b>${options.box.of}</b></span>`
        : "";
    const productBlock = list
        ? `<div class="dl-items${many ? " dl-many" : ""}${twoLineNames ? " dl-two" : ""}"><div class="dl-list">${list.rows.join("") || '<div class="dl-it"><span class="dl-n">—</span></div>'}</div>${shop}</div>`
        : shop
          ? `<div class="dl-items dl-shoponly">${shop}</div>`
          : "";

    return `
<div class="dispatch-label${dense ? " dl-dense" : ""}${crowded ? " dl-tight" : ""}${afterSale ? " dl-after" : ""}" dir="rtl">
    <div class="dl-top">
        <div class="dl-idc">
            <div class="dl-when">${formatLabelDate(order.created_at)}</div>
            <div class="dl-k">رقم الوصل</div>
            <div class="dl-oid${oidSize}">${e(id)}</div>
        </div>
        ${courierLogo || run || box ? `<div class="dl-logos${box && (run || courierLogo) ? " dl-logos-3" : ""}">${box}${run}${courierLogo}</div>` : ""}
        <div class="dl-qr">${qrSvg(id, { moduleSteps: 3, maxSizeMm: 21 })}</div>
    </div>
    <div class="dl-dest${slot && kindPill ? " dl-dest-tight" : ""}"><b>${e(order.city) || "—"}</b>${slotPill}${kindPill}</div>
    ${afterSale ? "" : warningTape(options.warnings ?? [], options.ownWarning ?? "")}
    ${!afterSale && options.rule ? ruleBox(options.rule) : ""}
    ${afterSale ? afterSaleSteps(order, items, options.pickup, payOut ? door.amount : 0) : ""}
    <div class="dl-cust">
        <div class="dl-who">
            <div class="dl-nm"><div class="dl-k">${giftTo ? "اسم المستلم" : "اسم الزبون"}</div><div class="dl-name">${e(contact.name)}</div></div>
            <div class="dl-tel dl-main"><span class="dl-lb">${PHONE_SIGN}<span class="dl-k">الهاتف</span></span><span class="dl-num">${e(formatLabelPhone(contact.phone))}</span></div>
            ${altPhone ? `<div class="dl-tel dl-alt"><span class="dl-lb"><span class="dl-k">احتياط</span></span><span class="dl-num">${e(formatLabelPhone(altPhone))}</span></div>` : ""}
        </div>
        ${giftBox
            ? `<div class="dl-cod dl-cod-gift"><div class="dl-k">${door.direction === "prepaid" ? CASH_LABEL.prepaid : "المبلغ في تطبيق المندوب"}</div><div class="dl-v">هدية</div><div class="dl-c">لا يُكتب السعر</div></div>`
            : `<div class="dl-cod${payOut ? " dl-cod-out" : ""}"><div class="dl-k">${cash.label}</div><div class="dl-v">${amountFormat.format(cash.amount)}</div><div class="dl-c">${payOut ? "لا تستلم مبلغاً" : "دينار عراقي"}</div></div>`}
    </div>
    <div class="dl-addr${order.notes ? " dl-addr-short" : ""}"><div class="dl-k">العنوان</div><div class="dl-addr-t">${e(order.address_details) || "—"}</div></div>
    ${order.notes ? `<div class="dl-notes" style="-webkit-line-clamp: ${noteLines}"><b>${afterSale ? "تعليمات" : "ملاحظة"}:</b> ${e(order.notes)}</div>` : ""}
    ${productBlock}
    ${note ? `<div class="dl-foot"><i class="dl-fz"></i>${note}</div>` : ""}
    <div class="dl-meta"><i></i><span class="dl-brand">${FERMI_WORDMARK_SVG}<small>${LABEL_FOOTER_TEXT}</small></span><i></i></div>
</div>`;
}

export const DISPATCH_LABEL_FONTS = "family=IBM+Plex+Sans+Arabic:wght@400;600;700&family=IBM+Plex+Mono:wght@500;700";

export const DISPATCH_LABEL_CSS = `
    .dispatch-label {
        width: 80mm; height: 120mm; padding: 3mm; overflow: hidden; box-sizing: border-box;
        display: flex; flex-direction: column; gap: 1.5mm;
        background: #fff; color: #000; direction: rtl;
        font-family: 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif;
    }
    .dispatch-label svg { display: block; }
    .dispatch-label > * { flex-shrink: 0; }
    /* When a long order still runs out of room the shop's note gives way first; the address and the QR never shrink. */
    .dispatch-label > .dl-foot { flex-shrink: 2; overflow: hidden; }
    .dl-top { display: flex; align-items: flex-end; gap: 3mm; border-bottom: .6mm solid #000; padding-bottom: 1.2mm; }
    .dl-idc { flex-shrink: 0; display: flex; flex-direction: column; gap: .6mm; }
    .dl-idc > .dl-k { font-size: 8pt; font-weight: 700; }
    .dl-when { font-family: 'IBM Plex Mono', monospace; font-size: 7.5pt; font-weight: 600; direction: ltr; text-align: right; white-space: nowrap; margin-bottom: .8mm; }
    .dl-oid { font-family: 'IBM Plex Mono', monospace; font-weight: 700; font-size: 17pt; line-height: 1; direction: ltr; text-align: right; white-space: nowrap; }
    .dl-oid-mid { font-size: 15pt; }
    .dl-oid-long { font-size: 12pt; }
    /* The label's place in the run over the courier's logo; both give way before the number or the QR do. */
    .dl-logos { flex: 0 1 auto; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 1.6mm; margin-bottom: .4mm; }
    .dl-run { display: flex; direction: rtl; align-items: center; gap: .8mm; border: .4mm solid #000; padding: .2mm 1.4mm; line-height: 1.2; }
    .dl-run b { font-family: 'IBM Plex Mono', monospace; font-size: 9pt; font-weight: 700; }
    .dl-run svg { width: 2.6mm; height: 2.6mm; }
    /* The box place is black, so the packer and the driver both see it first. */
    .dl-box { display: flex; direction: rtl; align-items: center; gap: .8mm; background: #000; color: #fff; padding: .3mm 1.6mm; line-height: 1.2;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .dl-box b { font-family: 'IBM Plex Mono', monospace; font-size: 10pt; font-weight: 700; }
    .dl-box small { font-size: 7.5pt; font-weight: 700; }
    .dl-box svg { width: 3.2mm; height: 3.2mm; }
    /* With the box place on top the column packs tighter, so the top row keeps its height. */
    .dl-logos-3 { gap: .5mm; }
    .dl-logos-3 .dl-courier { height: 6.6mm; }
    .dl-courier { flex-shrink: 1; min-width: 0; height: 7.5mm; width: auto; max-width: 19mm; object-fit: contain; }
    .dl-shop { flex-shrink: 0; width: 7mm; height: 7mm; background: center / contain no-repeat; filter: grayscale(1);
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    /* The Prime mark is one stylesheet image shared by every label, not a 19 KB path repeated per label. */
    .dl-prime { width: 18.5mm; background: url("data:image/svg+xml,${encodeURIComponent(PRIME_LOGO_SVG)}") center / contain no-repeat;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .dl-qr { flex-shrink: 0; margin-inline-start: auto; }
    .dl-dest { background: #000; color: #fff; padding: 2.4mm 3mm; display: flex; align-items: center; justify-content: space-between; gap: 2mm; }
    .dl-kind { flex-shrink: 0; background: #fff; color: #000; padding: .6mm 2.4mm; display: flex; flex-direction: column; align-items: center; line-height: 1.1;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .dl-kind b { font-size: 13pt; }
    .dl-slot { flex-shrink: 0; margin-inline-start: auto; border: .5mm solid #fff; padding: .2mm 2mm; display: flex; flex-direction: column; align-items: center; line-height: 1.05; }
    .dl-slot small { font-size: 7pt; font-weight: 600; }
    .dl-slot b { font-size: 11.5pt; white-space: nowrap; }
    /* Beside an after-sale pill: the city steps down a size so all three fit on one row. */
    .dl-dest-tight { gap: 1.2mm; }
    .dispatch-label .dl-dest.dl-dest-tight > b { font-size: 19pt; }
    .dl-dest-tight .dl-slot { padding: .2mm 1.4mm; }
    .dl-kind small { font-family: 'IBM Plex Mono', monospace; font-size: 7pt; font-weight: 700; }
    /* Refunds and replacements: a white city bar in a thick frame and a black trip tag, so a driver tells them apart at a glance. */
    .dl-after .dl-dest { background: #fff; color: #000; border: .8mm solid #000; padding: 1.4mm 2.4mm; }
    .dl-after .dl-kind { background: #000; color: #fff; display: grid; grid-template-columns: auto auto; column-gap: 1.4mm; padding: .6mm 2.2mm; align-items: center; justify-items: start; }
    .dl-after .dl-kind .dl-ki { grid-row: span 2; }
    .dl-after .dl-kind b { font-size: 13pt; line-height: 1.1; }
    .dl-after .dl-slot { border-color: #000; }
    .dl-ki { width: 5mm; height: 5mm; flex-shrink: 0; }
    /* The line is taller than the row it takes, so no letter loses its tail or its dots. */
    .dl-dest > b { display: block; min-width: 0; font-size: 27pt; line-height: 1.5; margin: -.25em 0; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .dl-tape { display: flex; align-items: center; justify-content: center; height: 8.4mm; margin-top: -2.4mm;
        background: repeating-linear-gradient(-45deg, #000 0 1.5mm, #fff 1.5mm 3mm); border-bottom: .5mm solid #000;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .dl-tape-in { background: #fff; display: flex; align-items: center; gap: 1.6mm; padding: 0 2.2mm; height: 6.8mm; border: .4mm solid #000; font-weight: 700; font-size: 9pt; }
    .dl-ico { height: 5.4mm; width: auto; }
    .dl-tape-n .dl-tape-in { gap: 1.4mm; padding: 0 1.8mm; max-width: 100%; }
    .dl-w { display: flex; align-items: center; gap: .9mm; white-space: nowrap; }
    .dl-w b { font-size: 8.5pt; font-weight: 700; }
    .dl-tape-n .dl-ico { height: 4.4mm; }
    .dl-sep { width: .35mm; align-self: stretch; margin: 1.1mm 0; background: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    /* One line wherever it fits: the label is already full, so the warning takes a single row. */
    .dl-seal { display: flex; align-items: center; gap: 1.8mm; padding: .5mm 1.8mm; border: .6mm solid #000; }
    .dl-seal .dl-ico { height: 5.4mm; flex-shrink: 0; }
    .dl-seal-t { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 1.2mm; min-width: 0; line-height: 1.2; }
    .dl-seal-t b { font-size: 9.5pt; }
    .dl-seal-t span { font-size: 7.5pt; font-weight: 700; }
    .dl-steps { display: flex; flex-direction: column; gap: 1mm; }
    .dl-step { display: flex; align-items: center; gap: 2mm; min-height: 8.5mm; padding: 0 2mm; border: .7mm solid #000; }
    .dl-take { background: #000; color: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .dl-step-k { flex-shrink: 0; display: flex; align-items: center; gap: 1mm; font-size: 8.5pt; padding-left: 2mm; border-left: .35mm solid currentColor; align-self: stretch; }
    .dl-step-v { min-width: 0; font-size: 13pt; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dl-money { font-family: 'IBM Plex Mono', monospace; font-size: 14pt; }
    .dl-step-v small { font-size: 7pt; }
    .dl-ai { width: 4.6mm; height: 4.6mm; flex-shrink: 0; }
    .dl-cust { display: grid; grid-template-columns: minmax(0, 1fr) 23mm; gap: 2mm; }
    .dl-who { border: .4mm solid #000; display: flex; flex-direction: column; min-width: 0; }
    .dl-nm { padding: 1.2mm 2mm 1.4mm; border-bottom: .4mm solid #000; }
    .dl-k { font-size: 6.8pt; font-weight: 600; line-height: 1.2; }
    .dl-name { font-size: 14.5pt; font-weight: 700; line-height: 1.15; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .dl-tel { display: flex; align-items: center; justify-content: space-between; gap: 1.5mm; padding: 1mm 2mm; }
    .dl-tel + .dl-tel { border-top: .3mm dashed #000; }
    .dl-pi { width: 3.4mm; height: 3.4mm; flex-shrink: 0; }
    .dl-lb { display: flex; align-items: center; gap: 1.2mm; }
    .dl-num { font-family: 'IBM Plex Mono', monospace; font-weight: 700; direction: ltr; unicode-bidi: isolate; white-space: nowrap; letter-spacing: -.2pt; }
    .dl-main .dl-num { font-size: 12.5pt; }
    .dl-alt .dl-num { font-size: 10pt; font-weight: 500; }
    .dl-cod { background: #000; color: #fff; padding: 1.6mm 1mm; display: flex; flex-direction: column; justify-content: center; text-align: center; gap: .6mm;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .dl-cod .dl-k { font-size: 7.5pt; font-weight: 700; }
    .dl-v { font-family: 'IBM Plex Mono', monospace; font-size: 15pt; font-weight: 700; line-height: 1.05; direction: ltr; }
    .dl-c { font-size: 7pt; font-weight: 600; }
    .dl-cod-out { background: #fff; color: #000; border: .9mm solid #000; }
    .dl-cod-out .dl-k { background: #000; color: #fff; margin: 0 .4mm; padding: .3mm 0; }
    .dl-cod-out .dl-c { font-weight: 700; }
    .dispatch-label .dl-cod-gift .dl-v { font-family: inherit; }
    .dl-addr-t { font-size: 10.5pt; font-weight: 600; line-height: 1.35; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }
    .dl-addr-short .dl-addr-t { -webkit-line-clamp: 2; }
    .dl-dense { gap: 1mm; }
    .dl-dense .dl-dest { padding: 1.6mm 3mm; }
    .dl-dense .dl-dest > b { font-size: 22pt; }
    .dl-dense .dl-name { font-size: 12pt; }
    .dl-dense .dl-tape { height: 6.6mm; margin-top: -.6mm; }
    .dl-dense .dl-tape-in { height: 5.4mm; font-size: 8pt; }
    .dl-dense .dl-ico { height: 4.2mm; }
    .dl-dense .dl-seal { padding: .3mm 1.6mm; }
    .dl-dense .dl-seal .dl-ico { height: 4.4mm; }
    .dl-dense .dl-seal-t { line-height: 1.1; }
    .dl-dense .dl-seal-t b { font-size: 9pt; }
    .dl-dense .dl-tel { padding: .6mm 2mm; }
    .dl-dense .dl-addr { display: flex; align-items: baseline; gap: 1.4mm; }
    .dl-dense .dl-addr .dl-k { flex-shrink: 0; }
    .dl-dense .dl-addr-t { font-size: 9pt; line-height: 1.3; min-width: 0; }
    .dl-dense .dl-notes { padding: .5mm 1.6mm; font-size: 8pt; }
    .dl-dense .dl-items { padding: .6mm 0; }
    .dl-notes { border: .3mm solid #000; padding: .8mm 1.6mm; font-size: 8.5pt; font-weight: 600; line-height: 1.3; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    /* The product list: a black count square per product, the name, its sizes in a box that is never cut, and the packer's marks. */
    .dl-items { display: flex; align-items: stretch; gap: 1.6mm; border-top: .3mm solid #000; border-bottom: .3mm solid #000; padding: .9mm 0; }
    .dl-list { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: .6mm; min-width: 0; }
    .dl-it { display: flex; align-items: center; gap: 1.2mm; font-size: 10.5pt; font-weight: 700; line-height: 1.15; min-width: 0; }
    .dl-q { flex-shrink: 0; min-width: 5mm; height: 4.6mm; display: grid; place-items: center; background: #000; color: #fff; font-family: 'IBM Plex Mono', monospace; font-size: 10pt;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    /* An amount («1.5 كغم») instead of a count: the box widens to fit it. */
    .dl-qa { padding: 0 1mm; font-family: inherit; font-size: 8.5pt; white-space: nowrap; }
    .dl-n { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dl-sz { flex-shrink: 0; font-style: normal; font-family: 'IBM Plex Mono', monospace; font-size: 8pt; font-weight: 700; border: .35mm solid #000; padding: 0 .9mm; line-height: 1.4; direction: ltr; }
    .dl-it i { flex-shrink: 0; font-style: normal; font-size: 7pt; font-weight: 700; border: .35mm solid #000; padding: 0 1mm; line-height: 1.45; }
    .dl-two .dl-n { white-space: normal; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .dl-more .dl-n { font-size: 8pt; border-bottom: .35mm dashed #000; }
    .dl-many { flex-direction: column; gap: .6mm; }
    .dl-many .dl-list { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: .5mm 2.4mm; align-items: center; }
    .dl-many .dl-it { font-size: 9pt; gap: 1mm; }
    /* A line's note sits under it, cut on one line. */
    .dl-in { display: flex; align-items: center; gap: .8mm; margin-top: -.3mm; padding-right: 5.2mm; font-size: 8pt; font-weight: 600; line-height: 1.15; min-width: 0; }
    .dl-in span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dl-ni { width: 2.8mm; height: 2.8mm; flex-shrink: 0; transform: scaleX(-1); }
    .dl-ib { display: flex; flex-direction: column; min-width: 0; }
    .dl-many .dl-in { font-size: 7.5pt; }
    .dl-many .dl-it i { font-size: 6.5pt; padding: 0 .7mm; }
    .dl-many .dl-q { min-width: 4.2mm; height: 4mm; font-size: 8.5pt; }
    /* The shop's line: name over its support number, the logo (or its first letter) at the far side. */
    .dl-shopc { flex-shrink: 0; display: flex; align-items: center; gap: 1.2mm; border-right: .3mm solid #000; padding-right: 1.4mm; max-width: 37mm; }
    .dl-si { flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-start; gap: .5mm; line-height: 1.15; min-width: 0; white-space: nowrap; }
    .dl-si b { font-size: 9pt; max-width: 28mm; overflow: hidden; text-overflow: ellipsis; }
    .dl-sp { display: flex; align-items: center; gap: .8mm; }
    .dl-sp .dl-pi { width: 2.8mm; height: 2.8mm; }
    .dl-sp .dl-num { font-size: 8pt; }
    .dl-mono { flex-shrink: 0; width: 7mm; height: 7mm; border-radius: 50%; background: #000; color: #fff; display: grid; place-items: center; font-size: 13pt; font-weight: 700;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .dl-many .dl-shopc, .dl-shoponly .dl-shopc { max-width: none; border-right: 0; padding-right: 0; gap: 1mm; }
    .dl-many .dl-shopc { border-top: .3mm dashed #000; padding-top: .6mm; justify-content: space-between; }
    .dl-many .dl-si, .dl-shoponly .dl-si { flex-direction: row; align-items: center; gap: 2mm; }
    .dl-many .dl-mono, .dl-shoponly .dl-mono, .dl-many .dl-shop, .dl-shoponly .dl-shop { width: 4.4mm; height: 4.4mm; font-size: 7.5pt; }
    .dl-shoponly { justify-content: flex-end; border-top: 0; }
    /* One line, printed whole or not at all: when a long order leaves no room it wraps into a column outside the label. */
    .dl-cnote { font-size: 8pt; font-weight: 600; line-height: 1.2; text-align: center; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .dl-foot { margin-top: auto; display: flex; flex-direction: column-reverse; flex-wrap: wrap; align-content: flex-start; }
    .dl-foot > * { width: 100%; flex-shrink: 0; }
    /* An empty first line, so the note has a line to wrap away from. */
    .dl-fz { height: 0; }
    /* The Fermi mark between two lines, with what it is under it. */
    .dl-meta { margin-top: auto; padding-top: 1mm; display: flex; justify-content: center; align-items: center; gap: 2mm; }
    .dl-foot + .dl-meta { margin-top: 0; }
    .dl-meta > i { flex: 1; border-top: .35mm solid #000; }
    .dl-brand { display: flex; flex-direction: column; align-items: center; gap: .3mm; }
    .dl-brand svg { height: 3.6mm; width: auto; }
    .dl-brand small { font-size: 6pt; font-weight: 600; line-height: 1; }
    .dl-dense .dl-meta { padding-top: .4mm; }
    .dl-dense .dl-brand svg { height: 3mm; }
    .dl-dense .dl-w b { font-size: 7.5pt; }
    .dl-dense .dl-tape-n .dl-ico { height: 3.8mm; }
    .dl-tight { gap: .8mm; }
    .dl-tight .dl-nm { padding: .8mm 2mm 1mm; }
    .dl-tight .dl-name { font-size: 11.5pt; line-height: 1.1; }
    .dl-tight .dl-brand { flex-direction: row; gap: 1.4mm; }
`;
