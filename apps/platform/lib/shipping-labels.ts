/**
 * The 80x120 mm thermal shipping label document: the only paper the store
 * prints on. One label per page, drawn by lib/dispatch-label.ts.
 */

import { baghdadDayKey } from "@/lib/order-window";
import type { Order } from "@/lib/supabase";
import type { AfterSalePickup } from "@/lib/after-sale/label-pickups";
import { DISPATCH_LABEL_CSS, DISPATCH_LABEL_FONTS, generateDispatchLabelHTML, type LabelRuleKind, type LabelWarningKey } from "@/lib/dispatch-label";
import { markLines, parcelMarks, type ProductMarksBook } from "@/lib/label-marks";
import { PACKING_SLIP_CSS, needsPackingSlip, packingSlipHTML } from "@/lib/packing-slip";

/** Pickup lines of the refund / replacement orders being printed, by order uuid (see loadAfterSalePickups). */
export type LabelPickups = Record<string, AfterSalePickup>;

/**
 * What a shop's own labels carry beyond the order: the Prime mark only when it
 * ships through Prime, its line (name, support number, logo), the warnings on
 * its tape, its parcel rule box, and its note to customers.
 */
export interface LabelBrand {
    primeLogo: boolean;
    /** The shop's logo as an image data URL (see lib/label-logo.ts); null = its first letter instead. */
    shopLogo: string | null;
    /** The shop's name and support number ("" = name only); null = the shop line is off. */
    shop: { name: string; phone: string } | null;
    /** Up to three warnings on the tape; none = no tape. */
    warnings: LabelWarningKey[];
    /** The shop's own words for the "own" warning. */
    ownWarning: string;
    /** The rule box; null = none. */
    rule: { kind: LabelRuleKind; text: string; subtext: string } | null;
    customerNote: string;
    /** Products that set their own warnings or rule (lib/label-marks.ts); absent = every product follows the shop. */
    productMarks?: ProductMarksBook;
    /** A packing slip with a tick box per piece after the labels of every order of three pieces or more. */
    packingSlip?: boolean;
}

// The logo goes into the stylesheet once, so it must be a plain base64 image:
// anything else could close the CSS string, and the PDF server fetches no URLs.
const LOGO_DATA_URL = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/** The shop logo's stylesheet rule, or "" when there is no usable logo. */
function shopLogoCss(logo: string | null): string {
    return logo && LOGO_DATA_URL.test(logo) ? `.dl-shop { background-image: url("${logo}"); }` : "";
}

/** One 80x120 mm label in CSS pixels (96 dpi), for on-screen previews. */
export const LABEL_PREVIEW_PX = { width: 302, height: 454 } as const;

const LABEL_FONT_LINK = `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?${DISPATCH_LABEL_FONTS}&display=swap" rel="stylesheet">`;

// Opens the print dialog once the label fonts are in, then closes the window.
const AUTO_PRINT_SCRIPT = `<script>
        window.onload = function() {
            document.fonts.ready.then(function() {
                window.print();
                window.onafterprint = function() { window.close(); };
            });
        };
    </script>`;

/** Boxes an order ships in: one label each. */
export function orderBoxes(order: Pick<Order, "parcel_count">): number {
    const boxes = Math.trunc(Number(order.parcel_count) || 1);
    return Math.min(9, Math.max(1, boxes));
}

export function shippingLabelHTML(
    order: Order,
    brand: LabelBrand,
    pickups: LabelPickups = {},
    run?: { n: number; of: number },
    box?: { n: number; of: number },
): string {
    // The tape and the rule box follow what is inside this parcel.
    const marks = parcelMarks(markLines(order), brand.productMarks, brand);
    return generateDispatchLabelHTML(order, {
        pickup: pickups[order.id],
        courierLogo: { show: brand.primeLogo },
        warnings: marks.warnings,
        ownWarning: brand.ownWarning,
        rule: marks.rule,
        customerNote: brand.customerNote,
        shop: brand.shop,
        shopLogo: Boolean(shopLogoCss(brand.shopLogo)),
        run,
        box,
    });
}

/**
 * A printable document of one label per 80x120 page. `autoPrint` adds the
 * script that opens the print dialog; the PDF route and the on-screen preview
 * leave it out.
 */
export function shippingLabelsDocument(
    orders: readonly Order[],
    brand: LabelBrand,
    pickups: LabelPickups = {},
    { autoPrint = false }: { autoPrint?: boolean } = {}
): string {
    // Each label says its place in the run, so a missing one shows before the driver leaves.
    // An order in several boxes prints one label per box, each counted in the run;
    // its packing slip (three pieces or more) follows its labels and is not counted.
    const parcels = orders.reduce((sum, order) => sum + orderBoxes(order), 0);
    const pages: string[] = [];
    let n = 0;
    for (const order of orders) {
        const boxes = orderBoxes(order);
        for (let b = 1; b <= boxes; b++) {
            n += 1;
            pages.push(`<div class="label-page">${shippingLabelHTML(order, brand, pickups, { n, of: parcels }, { n: b, of: boxes })}</div>`);
        }
        if (brand.packingSlip && needsPackingSlip(order)) pages.push(`<div class="label-page">${packingSlipHTML(order)}</div>`);
    }
    const labels = pages.join("\n");
    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <title>ملصقات الشحن - ${orders.length} طلب</title>
    ${LABEL_FONT_LINK}
    <style>
        @page { size: 80mm 120mm; margin: 0; }
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { background: #fff; }
        .label-page { page-break-after: always; width: 80mm; height: 120mm; }
        .label-page:last-child { page-break-after: avoid; }
        ${DISPATCH_LABEL_CSS}
        ${PACKING_SLIP_CSS}
        ${shopLogoCss(brand.shopLogo)}
        @media print {
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        }
    </style>
</head>
<body>
    ${labels}
    ${autoPrint ? AUTO_PRINT_SCRIPT : ""}
</body>
</html>`;
}

/**
 * Opens an empty print window. Call it synchronously inside the click handler,
 * before any await, so pop-up blockers allow it.
 */
export function openPrintWindow(): Window | null {
    return window.open("", "_blank", "width=600,height=800");
}

/** Writes a print document into a window from openPrintWindow; its own script starts printing. */
export function writePrintWindow(printWindow: Window, html: string): void {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
}

/**
 * Arabic download names for a run, dated by the Baghdad day, so the PDF and the
 * Prime file of one hand-off sit together in the downloads folder.
 */
export function runFileNames(orderCount: number, at: Date = new Date()): { labels: string; prime: string } {
    const day = baghdadDayKey(at);
    return {
        labels: `ملصقات الشحن - ${orderCount} طلب - ${day}.pdf`,
        prime: `ملف برايم - ${orderCount} طلب - ${day}.xlsx`,
    };
}
