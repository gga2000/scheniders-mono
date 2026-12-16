/**
 * The packing slip, 80 x 120 mm on the same thermal paper as the label: one
 * row per product line with a tick box for every piece, so the packer of a
 * big order ticks each piece as it goes into the box and nothing is left on
 * the shelf. It prints right after the order's label(s), only for orders of
 * three pieces or more (Orders board idea 11), and is never handed to the
 * courier. Black only, like the label.
 *
 * Every piece of order text is escaped: the slip is written into the same
 * same-origin print window as the label.
 */
import type { Order } from "@/lib/supabase";
import { lineQuantityText, soldBy } from "@scheniders/shared";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { totalPieces } from "@/lib/orders/fold-lines";
import { escapeHtml } from "@/lib/html-escape";
import { FERMI_WORDMARK_SVG } from "@/lib/label-brand";
import { LABEL_FOOTER_TEXT, labelReceiptNumber } from "@/lib/dispatch-label";

/** From this many pieces an order gets a packing slip. */
export const PACKING_SLIP_MIN_PIECES = 3;
/** Rows the slip lists; past this the last row sends the packer to the pull list. */
export const PACKING_SLIP_MAX_ROWS = 14;
/** Tick boxes drawn for one line; a bigger count is written beside them. */
const MAX_TICKS = 12;

type SlipOrder = Pick<Order, "items" | "is_return">;

/** The pieces the packer puts in the box(es); a line sold by the kilo or metre is one piece (one bag, one roll). */
export function slipPieces(order: SlipOrder): number {
    return totalPieces(mergeOrderItems(order.items));
}

/**
 * Orders that go out with three pieces or more. A refund ships nothing (the
 * courier brings the item back), so it never gets one; a replacement sends
 * new items and does.
 */
export function needsPackingSlip(order: SlipOrder): boolean {
    return !order.is_return && slipPieces(order) >= PACKING_SLIP_MIN_PIECES;
}

const e = (value: string | null | undefined) => escapeHtml(value ?? "");

function ticks(count: number): string {
    const drawn = Math.min(count, MAX_TICKS);
    const boxes = Array.from({ length: drawn }, () => "<i></i>").join("");
    return `<span class="ps-ticks">${boxes}${count > drawn ? `<em>+${count - drawn}</em>` : ""}</span>`;
}

/** The slip for one order: header to match it with its label, a tick row per line, and who packed and checked it. */
export function packingSlipHTML(order: Order): string {
    const lines = mergeOrderItems(order.items);
    const pieces = slipPieces(order);
    const boxes = Math.max(1, Math.trunc(Number(order.parcel_count) || 1));
    const shown = lines.length > PACKING_SLIP_MAX_ROWS ? lines.slice(0, PACKING_SLIP_MAX_ROWS - 1) : lines;
    const rows = shown.map((line) => {
        const size = line.variant_name?.trim();
        const marks = `${line.gift_wrap === true ? "<b class=\"ps-m\">هدية</b>" : ""}${line.is_open_box === true ? "<b class=\"ps-m\">اوبن بوكس</b>" : ""}`;
        const note = line.note?.trim() ? `<span class="ps-note">${e(line.note.trim())}</span>` : "";
        // A line sold by an amount is one bag or roll: one tick, its amount in the count box.
        const amount = soldBy(line) ? lineQuantityText(line) : null;
        return `<div class="ps-row"><b class="ps-q${amount ? " ps-qa" : ""}">${amount ? e(amount) : line.quantity}</b><div class="ps-what"><span class="ps-n">${e(line.name)}</span>${size ? `<em class="ps-sz">${e(size)}</em>` : ""}${marks}${note}</div>${ticks(amount ? 1 : line.quantity)}</div>`;
    });
    if (shown.length < lines.length) {
        rows.push(`<div class="ps-row ps-more">+${lines.length - shown.length} منتج ثاني، شوفها بقائمة السحب</div>`);
    }
    const dense = shown.length > 8 || shown.some((line) => line.note?.trim());

    return `
<div class="packing-slip${dense ? " ps-dense" : ""}" dir="rtl">
    <div class="ps-top">
        <div class="ps-title"><b>ورقة التعبئة</b><span>علّم كل قطعة تدخل بالكارتون</span></div>
        <div class="ps-id"><span>رقم الوصل</span><b>${e(labelReceiptNumber(order.order_id))}</b></div>
    </div>
    <div class="ps-who">
        <span class="ps-name">${e(order.customer_name)}</span>
        <span class="ps-city">${e(order.city)}</span>
        <span class="ps-count"><b>${pieces}</b> قطعة</span>
        ${boxes > 1 ? `<span class="ps-count ps-boxes">${boxes === 2 ? "طردين" : `<b>${boxes}</b> طرود`}</span>` : ""}
    </div>
    <div class="ps-list">${rows.join("")}</div>
    <div class="ps-sign"><span>عبّأها</span><i></i><span>راجعها</span><i></i></div>
    <div class="dl-meta"><i></i><span class="dl-brand">${FERMI_WORDMARK_SVG}<small>${LABEL_FOOTER_TEXT}</small></span><i></i></div>
</div>`;
}

export const PACKING_SLIP_CSS = `
    .packing-slip {
        width: 80mm; height: 120mm; padding: 3mm; overflow: hidden; box-sizing: border-box;
        display: flex; flex-direction: column; gap: 1.6mm;
        background: #fff; color: #000; direction: rtl;
        font-family: 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif;
    }
    .packing-slip > * { flex-shrink: 0; }
    .packing-slip svg { display: block; }
    .ps-top { display: flex; align-items: flex-end; justify-content: space-between; gap: 2mm; border-bottom: .6mm solid #000; padding-bottom: 1.2mm; }
    .ps-title { display: flex; flex-direction: column; gap: .4mm; line-height: 1.1; }
    .ps-title b { font-size: 15pt; }
    .ps-title span { font-size: 7.5pt; font-weight: 600; }
    .ps-id { display: flex; flex-direction: column; align-items: flex-end; gap: .4mm; line-height: 1; }
    .ps-id span { font-size: 7pt; font-weight: 700; }
    .ps-id b { font-family: 'IBM Plex Mono', monospace; font-size: 15pt; direction: ltr; white-space: nowrap; }
    .ps-who { display: flex; align-items: center; gap: 1.6mm; min-width: 0; font-size: 9pt; font-weight: 700; }
    .ps-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ps-city { flex-shrink: 0; font-weight: 600; }
    .ps-city::before { content: "·"; margin-inline-end: 1.6mm; }
    .ps-count { flex-shrink: 0; margin-inline-start: auto; background: #000; color: #fff; padding: .2mm 1.8mm; font-size: 8pt;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .ps-count b { font-family: 'IBM Plex Mono', monospace; font-size: 10pt; }
    .ps-boxes { margin-inline-start: 0; background: #fff; color: #000; border: .4mm solid #000; }
    .ps-list { display: flex; flex-direction: column; border-top: .3mm solid #000; min-height: 0; flex-shrink: 1; overflow: hidden; }
    .ps-row { display: flex; align-items: center; gap: 1.6mm; padding: 1.2mm 0; border-bottom: .3mm dashed #000; min-width: 0; }
    .ps-q { flex-shrink: 0; min-width: 5.4mm; height: 5mm; display: grid; place-items: center; background: #000; color: #fff; font-family: 'IBM Plex Mono', monospace; font-size: 10.5pt;
        -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .ps-qa { padding: 0 1mm; font-family: inherit; font-size: 8.5pt; white-space: nowrap; }
    .ps-what { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: .6mm 1.2mm; line-height: 1.2; }
    .ps-n { min-width: 0; max-width: 100%; font-size: 10pt; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ps-sz { flex-shrink: 0; font-style: normal; font-family: 'IBM Plex Mono', monospace; font-size: 8pt; font-weight: 700; border: .35mm solid #000; padding: 0 .9mm; line-height: 1.4; direction: ltr; }
    .ps-m { flex-shrink: 0; font-size: 7pt; border: .35mm solid #000; padding: 0 1mm; line-height: 1.45; }
    .ps-note { flex-basis: 100%; min-width: 0; font-size: 7.5pt; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* A tick box for every piece; a line of more than twelve writes the rest beside them. */
    .ps-ticks { flex-shrink: 0; max-width: 27mm; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .9mm; }
    .ps-ticks i { width: 4mm; height: 4mm; border: .45mm solid #000; box-sizing: border-box; }
    .ps-ticks em { font-style: normal; font-family: 'IBM Plex Mono', monospace; font-size: 8pt; font-weight: 700; align-self: center; }
    .ps-more { font-size: 8pt; font-weight: 700; justify-content: center; }
    .ps-dense { gap: 1.2mm; }
    .ps-dense .ps-row { padding: .7mm 0; gap: 1.2mm; }
    .ps-dense .ps-n { font-size: 9pt; }
    .ps-dense .ps-q { min-width: 4.6mm; height: 4.4mm; font-size: 9pt; }
    .ps-dense .ps-ticks i { width: 3.4mm; height: 3.4mm; }
    .ps-sign { margin-top: auto; display: grid; grid-template-columns: auto 1fr auto 1fr; align-items: end; gap: 1.6mm; font-size: 8pt; font-weight: 700; padding-top: 2mm; }
    .ps-sign i { border-bottom: .35mm solid #000; height: 4mm; }
    .packing-slip .dl-meta { margin-top: 0; }
`;
