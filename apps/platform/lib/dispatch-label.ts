/**
 * "Dispatch" shipping label, 80 x 120 mm, for thermal printers.
 *
 * Built for the courier's two-second read: destination city in a reversed
 * band, the shop's fragile-glass tape when it ships glass, the customer card (name, main phone,
 * backup phone) beside the cash box, then the address and a full-width
 * barcode. Black only: a thermal head cannot print grey.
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
import { code128Svg, qrSvg } from "@/lib/print-codes";
import { escapeHtml } from "@/lib/html-escape";
import { FERMI_WORDMARK_SVG, PRIME_LOGO_SVG } from "@/lib/label-brand";
import type { AfterSalePickup } from "@/lib/after-sale/label-pickups";
import { deliverySlotParts, formatDeliverySlot, parseDeliverySlot, type DeliverySlot } from "@/lib/orders/delivery-slot";
import { deliveryContact, isGiftDelivery } from "@scheniders/shared";

const WARNING_SIGN = `<svg viewBox="0 0 24 22" class="dl-ico" aria-hidden="true"><path d="M12 1.2 23 20.8H1z" fill="#000"/><path d="M12 4.6 19.9 18.8H4.1z" fill="#fff"/><rect x="10.7" y="8.4" width="2.6" height="6" rx=".6" fill="#000"/><rect x="10.7" y="15.6" width="2.6" height="2.4" rx=".6" fill="#000"/></svg>`;
const GLASS_SIGN = `<svg viewBox="0 0 20 24" class="dl-ico" aria-hidden="true"><path d="M3 1h14l-.6 6.2c-.4 4-3 6.4-6.4 6.6-3.4-.2-6-2.6-6.4-6.6z" fill="#000"/><path d="M10.6 1.6 8.8 5.4l2.4 1.6-2 4.2" fill="none" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/><rect x="9" y="13.4" width="2" height="7" fill="#000"/><rect x="5" y="20.4" width="10" height="2.2" rx=".8" fill="#000"/></svg>`;
// Arrows point the way the goods move: out of the courier's hands, or back into them.
// The "no entry" sign: a solid disc with a white bar, the plainest "forbidden" a thermal head can print.
const NO_OPEN_SIGN = `<svg viewBox="0 0 24 24" class="dl-ico" aria-hidden="true"><circle cx="12" cy="12" r="11.6" fill="#000"/><rect x="4.4" y="9.7" width="15.2" height="4.6" rx=".9" fill="#fff"/></svg>`;
const OUT_SIGN = `<svg viewBox="0 0 16 16" class="dl-ai" aria-hidden="true"><path d="M2 8h9.5M8 3.5 12.5 8 8 12.5" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="square"/></svg>`;
const BACK_SIGN = `<svg viewBox="0 0 16 16" class="dl-ai" aria-hidden="true"><path d="M14 8H4.5M8 3.5 3.5 8 8 12.5" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="square"/></svg>`;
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

/** Order time in Baghdad as 30.10.2026 08:46. */
export function formatLabelDate(iso: string): string {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Baghdad",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(new Date(iso));
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
    return `${get("day")}.${get("month")}.${get("year")} ${get("hour")}:${get("minute")}`;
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

export interface DispatchLabelOptions {
    showBarcode: boolean;
    /** Pickup lines of a refund or replacement order, when it has them. */
    pickup?: AfterSalePickup;
    /** Courier logo beside the order number; a custom URL replaces the built-in Prime mark. */
    courierLogo?: { show: boolean; url?: string };
    /** The "handle with care" tape: any shop whose goods can break switches it on. */
    fragileWarning?: boolean;
    /**
     * The "do not open" box: any shop that wants its parcels to reach the customer
     * unopened switches it on, and can change both lines. Absent = no box.
     */
    noOpen?: { text: string; subtext: string } | null;
    /** The shop's own words to its customer, above the barcode when the label has room for them; empty = none. */
    customerNote?: string;
    /** The shop's logo beside the courier logo; the image itself comes from the document's stylesheet (shippingLabelsDocument). */
    shopLogo?: boolean;
}

const itemList = (items: { name: string; qty: number }[]): string =>
    items.map((i) => `${escapeHtml(i.name)}${i.qty > 1 ? ` × ${i.qty}` : ""}`).join("، ");

/**
 * The refund / replacement block: what kind of trip this is, what the courier
 * hands over and what they take back. On a refund `order.items` are the items
 * coming back; on a replacement they are the new items going out, and the old
 * ones come from the after-sale pickup lines.
 */
/** Most product cells a label prints; past it the last cell says how many more. */
export const LABEL_LIST_MAX = 6;

/**
 * The products block for an order with many products (many-item board, idea
 * 10). Up to two products that fit keep today's one line (returns null). From
 * three, or when the names would be cut, the label prints a two-column list:
 * quantity, product, sizes folded («تيشيرت (M L×2)»), so the packer and the
 * courier see every piece. Past LABEL_LIST_MAX cells the last one reads
 * «+N منتج ثاني» and the packing list holds the rest.
 */
export function labelProductList(lines: Order["items"]): string | null {
    const entries = foldOrderLines(mergeOrderItems(lines ?? [])).map((entry) => {
        const first = entry.lines[0];
        // The size is printed apart so a long name never cuts it off.
        const size = entry.lines.length > 1 ? foldedSizesText(entry.sizes) : (first.variant_name?.trim() ?? "");
        return { name: first.gift_wrap === true ? `${first.name} · تغليف هدية` : first.name, size, qty: entry.quantity };
    });
    const oneLineText = entries.map((x) => `${x.name}${x.size ? ` (${x.size})` : ""}${x.qty > 1 ? ` × ${x.qty}` : ""}`).join("، ");
    if (entries.length <= 2 && oneLineText.length <= LABEL_ONE_LINE_CHARS) return null;
    const pieces = entries.reduce((sum, x) => sum + x.qty, 0);
    const shown = entries.length > LABEL_LIST_MAX ? entries.slice(0, LABEL_LIST_MAX - 1) : entries;
    const more = entries.length - shown.length;
    const cells = shown.map((x) => `<span><b>${x.qty}</b><i>${escapeHtml(x.name)}</i>${x.size ? `<em>${escapeHtml(x.size)}</em>` : ""}</span>`).join("") + (more > 0 ? `<span class="dl-list-more">+${more} منتج ثاني</span>` : "");
    return `<div class="dl-list"><div class="dl-list-g">${cells}</div><div class="dl-list-n"><b>${pieces} قطعة</b><span>${entries.length} منتج</span></div></div>`;
}

/** About what the one products line holds at 10.5pt beside its piece count before it cuts. */
const LABEL_ONE_LINE_CHARS = 38;

function afterSaleLines(order: Order, items: { name: string; qty: number }[], pickup: AfterSalePickup | undefined): string {
    const isRefund = Boolean(order.is_return);
    const back = pickup ? pickup.items : isRefund ? items : null;
    const backText = back === null ? "المنتج القديم (حسب الطلب الأصلي)" : back.length === 0 ? "لا شيء — الزبون يحتفظ بالمنتج" : itemList(back);
    const lines = isRefund
        ? `<div class="dl-as-l"><span class="dl-as-k">${BACK_SIGN}استلم من الزبون</span><span class="dl-as-v">${backText}</span></div>`
        : `<div class="dl-as-l"><span class="dl-as-k">${OUT_SIGN}سلّم للزبون</span><span class="dl-as-v">${itemList(items) || "—"}</span></div>
        <div class="dl-as-l"><span class="dl-as-k">${BACK_SIGN}استلم منه</span><span class="dl-as-v">${backText}</span></div>`;
    return `<div class="dl-as">${lines}</div>`;
}

/** The tape words as printed, and the no-opening words a shop starts from. */
export const LABEL_FRAGILE_TEXT = "قابل للكسر · يُحمل بعناية";
export const LABEL_NO_OPEN_TEXT = "يمنع فتح الطرد منعاً باتاً";

/** Longest words the shop can put on the label (Settings > Label), so each block keeps its lines. */
export const LABEL_TEXT_LIMITS = { noOpenText: 40, noOpenSubtext: 60, customerNote: 55 } as const;

/** The footer every label carries: the system the shop runs its orders on. */
export const LABEL_FOOTER_TEXT = "نظام فيرمي لإدارة الطلبات";

const FRAGILE_TAPE = `<div class="dl-tape"><div class="dl-tape-in">${WARNING_SIGN}<span>${LABEL_FRAGILE_TEXT}</span>${GLASS_SIGN}</div></div>`;

/** Every parcel going out to a customer, when the shop switched it on: it is handed over unopened. */
const noOpenBox = ({ text, subtext }: { text: string; subtext: string }): string =>
    `<div class="dl-seal">${NO_OPEN_SIGN}<div class="dl-seal-t"><b>${escapeHtml(text)}</b>${subtext ? `<span>${escapeHtml(subtext)}</span>` : ""}</div></div>`;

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

export function generateDispatchLabelHTML(order: Order, options: DispatchLabelOptions): string {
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
    // A wrapped line says so: whoever packs it wraps it.
    const items = mergeOrderItems(order.items).map((i) => ({
        name: i.gift_wrap === true ? `${orderItemLabel(i)} · تغليف هدية` : orderItemLabel(i),
        qty: i.quantity,
    }));
    const pieces = items.reduce((sum, i) => sum + i.qty, 0);
    const productList = afterSale ? null : labelProductList(order.items);
    const e = (value: string | null | undefined) => escapeHtml(value ?? "");
    const courierLogo = !options.courierLogo?.show || leftWithOtherCourier(order)
        ? ""
        : options.courierLogo.url
          ? `<img class="dl-courier" src="${e(options.courierLogo.url)}" alt="">`
          : `<span class="dl-courier dl-prime" role="img" aria-label="Prime"></span>`;

    const original = options.pickup?.originalOrderNumber;
    const kindPill = afterSale
        ? `<span class="dl-kind"><b>${order.is_return ? "استرجاع" : "استبدال"}</b>${original ? `<small>عن <bdi dir="ltr">#${e(original)}</bdi></small>` : ""}</span>`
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

    // Long orders switch to a tighter type scale so the barcode always keeps its full space.
    const dense =
        afterSale ||
        productList !== null ||
        Boolean(order.notes) ||
        contact.name.length > DENSE_NAME_CHARS ||
        (order.address_details ?? "").length > DENSE_ADDRESS_CHARS;
    // With two logos beside it, a long number steps down a size so the logos keep a readable width.
    const shopLogo = Boolean(options.shopLogo);
    // The shop's note sits above the barcode, on parcels handed to the customer.
    const note = options.customerNote && !order.is_return ? `<div class="dl-cnote">${e(options.customerNote)}</div>` : "";
    const oidSize = id.length > (shopLogo ? 9 : 11) ? " dl-oid-long" : id.length > (shopLogo ? 7 : 9) ? " dl-oid-mid" : "";

    return `
<div class="dispatch-label${dense ? " dl-dense" : ""}" dir="rtl">
    <div class="dl-top">
        <div class="dl-idc">
            <div class="dl-k">رقم الوصل</div>
            <div class="dl-oid${oidSize}">${e(id)}</div>
        </div>
        ${courierLogo || shopLogo ? `<div class="dl-logos">${courierLogo}${shopLogo ? `<span class="dl-shop" role="img" aria-label="logo"></span>` : ""}</div>` : ""}
        <div class="dl-qr">${qrSvg(id, { moduleSteps: 3, maxSizeMm: 21 })}</div>
    </div>
    <div class="dl-dest${slot && kindPill ? " dl-dest-tight" : ""}"><b>${e(order.city) || "—"}</b>${slotPill}${kindPill}</div>
    ${options.fragileWarning ? FRAGILE_TAPE : ""}
    ${options.noOpen && !order.is_return ? noOpenBox(options.noOpen) : ""}
    ${afterSale ? afterSaleLines(order, items, options.pickup) : ""}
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
    ${afterSale ? "" : productList ?? `<div class="dl-row"><span class="dl-items"><span class="dl-k">المنتج</span> ${itemList(items) || "—"}</span><span class="dl-pcs">${pieces} قطعة</span></div>`}
    ${options.showBarcode || note ? `<div class="dl-foot">${options.showBarcode ? `<div class="dl-bc">${code128Svg(id, { heightMm: dense ? 7 : 8, maxWidthMm: 74 })}</div>` : ""}${note}</div>` : ""}
    <div class="dl-meta"><span class="dl-brand"><span>${LABEL_FOOTER_TEXT}</span>${FERMI_WORDMARK_SVG}</span><span class="dl-date">${formatLabelDate(order.created_at)}</span></div>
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
    /* When a long order still runs out of room, the notes give way first, then the barcode's
       height (a 1D code still scans when shorter); the address and the QR never shrink. */
    .dispatch-label > .dl-foot { flex-shrink: 2; min-height: 5mm; overflow: hidden; }
    .dl-top { display: flex; align-items: flex-end; gap: 3mm; border-bottom: .6mm solid #000; padding-bottom: 1.2mm; }
    .dl-idc { flex-shrink: 0; display: flex; flex-direction: column; gap: .6mm; }
    .dl-idc > .dl-k { font-size: 8pt; font-weight: 700; }
    .dl-oid { font-family: 'IBM Plex Mono', monospace; font-weight: 700; font-size: 17pt; line-height: 1; direction: ltr; text-align: right; white-space: nowrap; }
    .dl-oid-mid { font-size: 15pt; }
    .dl-oid-long { font-size: 12pt; }
    /* The courier's logo, then the shop's own to its left; both give way before the number or the QR do. */
    .dl-logos { flex: 0 1 auto; min-width: 0; display: flex; align-items: flex-end; gap: 2mm; margin-bottom: .4mm; }
    .dl-courier { flex-shrink: 1; min-width: 0; height: 7.5mm; width: auto; max-width: 19mm; object-fit: contain; }
    .dl-shop { flex-shrink: 1; width: 15mm; min-width: 7mm; height: 9mm; background: center / contain no-repeat; filter: grayscale(1);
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
    .dl-dest > b { display: block; min-width: 0; font-size: 27pt; line-height: 1; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .dl-tape { display: flex; align-items: center; justify-content: center; height: 8.4mm; margin-top: -2.4mm;
        background: repeating-linear-gradient(-45deg, #000 0 1.5mm, #fff 1.5mm 3mm); border-bottom: .5mm solid #000;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .dl-tape-in { background: #fff; display: flex; align-items: center; gap: 1.6mm; padding: 0 2.2mm; height: 6.8mm; border: .4mm solid #000; font-weight: 700; font-size: 9pt; }
    .dl-ico { height: 5.4mm; width: auto; }
    /* One line wherever it fits: the label is already full, so the warning takes a single row. */
    .dl-seal { display: flex; align-items: center; gap: 1.8mm; padding: .5mm 1.8mm; border: .6mm solid #000; }
    .dl-seal .dl-ico { height: 5.4mm; flex-shrink: 0; }
    .dl-seal-t { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 1.2mm; min-width: 0; line-height: 1.2; }
    .dl-seal-t b { font-size: 9.5pt; }
    .dl-seal-t span { font-size: 7.5pt; font-weight: 700; }
    .dl-as { border: .7mm solid #000; }
    .dl-as-l { display: flex; align-items: baseline; gap: 1.6mm; padding: .5mm 2mm; font-size: 9pt; font-weight: 700; line-height: 1.3; }
    .dl-as-l + .dl-as-l { border-top: .3mm dashed #000; }
    .dl-as-k { flex-shrink: 0; display: flex; align-items: center; gap: 1mm; font-size: 7.5pt; }
    .dl-as-v { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dl-ai { width: 3.2mm; height: 3.2mm; }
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
    .dl-dense .dl-row { padding: .8mm 0; }
    .dl-notes { border: .3mm solid #000; padding: .8mm 1.6mm; font-size: 8.5pt; font-weight: 600; line-height: 1.3; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .dl-row { display: flex; justify-content: space-between; align-items: baseline; gap: 2mm; font-size: 10.5pt; font-weight: 700; border-top: .3mm solid #000; border-bottom: .3mm solid #000; padding: 1.2mm 0; }
    .dl-items { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dl-row > span:not(.dl-items) { white-space: nowrap; }
    .dl-items .dl-k { margin-inline-end: 1mm; }
    .dl-pcs { font-size: 8.5pt; }
    .dl-list { flex-shrink: 0; border-top: .3mm solid #000; border-bottom: .3mm solid #000; padding: .8mm 0; display: flex; gap: 2mm; align-items: center; }
    .dl-list-g { flex: 1; }
    .dl-list-n { flex-shrink: 0; display: flex; flex-direction: column; align-items: center; line-height: 1.15; border-inline-start: .3mm solid #000; padding-inline-start: 1.6mm; }
    .dl-list-n b { font-size: 9pt; white-space: nowrap; }
    .dl-list-n span { font-size: 7pt; font-weight: 600; white-space: nowrap; }
    .dl-list-g { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 2.4mm; row-gap: .2mm; font-size: 8.6pt; font-weight: 700; line-height: 1.25; }
    .dl-list-g > span { min-width: 0; display: flex; align-items: baseline; gap: 1mm; white-space: nowrap; }
    .dl-list-g b { flex-shrink: 0; font-family: 'IBM Plex Mono', monospace; }
    .dl-list-g i { font-style: normal; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .dl-list-g em { flex-shrink: 0; max-width: 17mm; overflow: hidden; font-style: normal; font-size: 8pt; border: .25mm solid #000; padding: 0 .8mm; direction: ltr; }
    .dl-list-more { font-weight: 600; }
    .dl-meta { display: flex; justify-content: space-between; align-items: center; font-size: 6.5pt; margin-top: -.6mm; }
    .dl-brand { display: flex; align-items: center; gap: 1.2mm; font-weight: 700; }
    .dl-brand svg { height: 3.2mm; width: auto; }
    /* One line: a full label still keeps its barcode at full height. */
    .dl-cnote { font-size: 8pt; font-weight: 600; line-height: 1.2; text-align: center; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .dl-date { font-family: 'IBM Plex Mono', monospace; font-weight: 500; direction: ltr; }
    /* Bottom up: the barcode, then the shop's note above it. When a long order leaves no room the
       note wraps into a second column outside the label, so it is printed whole or not at all. */
    .dl-foot { margin-top: auto; display: flex; flex-direction: column-reverse; flex-wrap: wrap; align-content: flex-start; }
    .dl-foot > * { width: 100%; flex-shrink: 0; }
    .dl-foot > .dl-cnote { margin-bottom: .6mm; }
    .dl-bc { display: flex; justify-content: center; }
`;
