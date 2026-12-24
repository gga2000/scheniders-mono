import type * as XLSXTypes from "xlsx";
import { deliveryContact, lineQuantityText, soldBy, toLatinDigits } from "@scheniders/shared";
import type { Order } from "@/types/order";
import { extractGovernorate } from "@/lib/address-validator";
import { doorCashAmounts } from "@/lib/order-money";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { orderItemLabel } from "@/lib/orders/item-label";
import { baghdadDayKey } from "@/lib/order-window";

/**
 * The courier upload sheets (Prime and Al-Waseet), as plain rows. The orders
 * page downloads them in the browser; the shipping-export route builds the same
 * file on the server for a batch Claude prepared. One builder, so the two can
 * never disagree about an amount or a governorate.
 */

export type CourierCompany = "prime" | "waseet";

export const COURIER_LABELS: Record<CourierCompany, string> = { prime: "Prime", waseet: "Al-Waseet" };

export type CourierSheetOrder = Pick<
    Order,
    | "order_id"
    | "customer_name"
    | "phone"
    | "secondary_phone"
    | "city"
    | "governorate_code"
    | "validated_governorate_code"
    | "address_details"
    | "items"
    | "notes"
    | "price"
    | "delivery_fee"
    | "discount_amount"
    | "payment_status"
    | "is_return"
    | "is_replacement"
    | "prime_district"
    | "is_test"
    | "is_gift"
    | "recipient_name"
    | "recipient_phone"
    | "payer"
    | "parcel_count"
>;

/** The columns the sheets read, for a select. */
export const COURIER_SHEET_COLUMNS =
    "id, order_id, customer_name, phone, secondary_phone, city, governorate_code, validated_governorate_code, " +
    "address_details, items, notes, price, delivery_fee, discount_amount, payment_status, is_return, is_replacement, prime_district, is_test, " +
    "is_gift, recipient_name, recipient_phone, payer, parcel_count";

export type CourierSheet = {
    sheetName: string;
    headers: string[];
    rows: Record<string, string | number>[];
    widths: number[];
    filename: string;
};

/** Courier-facing note (Arabic) flagging an order as already paid → collect 0 COD. */
const PREPAID_NOTE = "طلب مدفوع مسبقا";

/**
 * Helper to clean phone numbers for export
 * - Reads Arabic digits as digits
 * - Removes 964 prefix
 * - Removes leading zeros
 * - Removes non-digit characters
 */
export function cleanPhoneForExport(phone: string): string {
    if (!phone) return "";
    // Arabic digits first: \D would otherwise drop them and leave no phone.
    let cleaned = toLatinDigits(phone).replace(/\D/g, "");
    // Remove 964 country code prefix
    if (cleaned.startsWith("964")) {
        cleaned = cleaned.substring(3);
    }
    // Remove leading zeros
    cleaned = cleaned.replace(/^0+/, "");
    return cleaned;
}

/** Pieces in the parcel (the courier's "عدد القطع"); a line sold by the kilo or metre is one piece, whatever its amount. */
export const totalQuantity = (order: CourierSheetOrder) =>
    (order.items ?? []).reduce((sum, item) => sum + (soldBy(item) ? 1 : item.quantity || 1), 0) || 1;

/** What the parcel holds, as the courier sees it, with the size or colour. */
export const productType = (order: CourierSheetOrder) =>
    mergeOrderItems(order.items)
        .filter((item) => item.name)
        // A line sold by an amount says how much: «عسل 1.5 كغم».
        .map((item) => (soldBy(item) ? `${orderItemLabel(item)} ${lineQuantityText(item)}` : orderItemLabel(item)))
        .join(" + ") || "ملابس";

/**
 * The courier's line for an order packed in more than one box. The courier has
 * no box field (Prime's case is one receipt number), so the note says how many
 * boxes share the receipt and the driver collects them all; one box says nothing.
 */
export function parcelNote(count: number | null | undefined): string {
    const boxes = Math.trunc(Number(count) || 1);
    if (boxes <= 1) return "";
    return boxes === 2 ? "طردين بنفس الوصل" : `${boxes} طرود بنفس الوصل`;
}

// Prepaid orders: courier must not collect COD, so the amount is 0
// (doorCashAmounts) and a note flags it as already paid for the courier.
// A parcel in several boxes says so first: the driver must not leave one behind.
export function courierNotes(order: CourierSheetOrder): string {
    const isPrepaid = order.payment_status === "prepaid" || order.payment_status === "paid";
    return [parcelNote(order.parcel_count), isPrepaid ? PREPAID_NOTE : "", order.notes ?? ""].filter(Boolean).join(" - ");
}

const payAmount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/**
 * The notes cell of the Prime and Al-Waseet files. Where the courier pays the
 * customer (a refund, or a replacement for a cheaper item) the amount column
 * says 0 to collect, so what to pay leads the note, as on the label and in
 * the Prime API's remark: «ادفع للزبون 29,750 د.ع».
 */
export function sheetNotes(order: CourierSheetOrder): string {
    const { pay } = doorCashAmounts(order);
    const notes = courierNotes(order);
    if (pay <= 0) return notes;
    return [`ادفع للزبون ${payAmount.format(pay)} د.ع`, notes].filter(Boolean).join(" - ");
}

/** The order's governorate code (BGD, BAS…), read from the city text when the order has none. */
export function courierGovernorateCode(
    order: Pick<CourierSheetOrder, "validated_governorate_code" | "governorate_code" | "city" | "address_details">,
): string {
    const stored = order.validated_governorate_code || order.governorate_code;
    if (stored) return stored;
    if (!order.city) return "";
    return extractGovernorate(order.city, undefined, order.address_details).governorate?.code || "";
}

/** The governorate's Arabic name (بغداد, البصرة…), or "" when none can be read. */
export function governorateNameAr(
    order: Pick<CourierSheetOrder, "validated_governorate_code" | "governorate_code" | "city" | "address_details">,
): string {
    const govCode = order.validated_governorate_code || order.governorate_code || "";
    if (govCode) {
        // INT-3: the code was passed in the `city` slot. The signature is
        // extractGovernorate(city?, governorateCode?, addressDetails?), so the
        // code-resolution branch never ran. That branch is not merely tidier:
        // 16 of the 18 canonical codes return null from the city slot, and
        // only BGD and KOT happen to resolve there — which is why a spot-check
        // with Baghdad looks fine. 214 real orders hold one of the other 16
        // codes with a city that names no province, and for those the courier
        // received an empty governorate while the data sat in the row.
        const { governorate } = extractGovernorate(undefined, govCode, undefined);
        if (governorate?.nameAr) return governorate.nameAr;
    }
    if (!order.city) return "";
    return extractGovernorate(order.city, undefined, order.address_details).governorate?.nameAr || "";
}

const today = () => baghdadDayKey();

/** Prime upload sheet. Matches the exact column structure of PrimeUploadSample.xlsx. */
export function primeSheet(orders: CourierSheetOrder[]): CourierSheet {
    // Prime headers (Arabic, exact match to their sample)
    const headers = [
        "ملاحظات",
        "عدد القطع",
        "يحتوي على ارجاع بضاعة؟",
        "هاتف المستلم",
        "تفاصيل العنوان",
        "شفرة المحافظة",
        "أسم المستلم",
        "المبلغ عراقي",
        "رقم الوصل",
        "كود الشحنة",
        "هاتف المستلم 2",
        "نوع البضاعة",
    ];

    const rows = orders.map((order) => {
        const govCode = courierGovernorateCode(order);

        // Clean Order ID:
        // 1. Remove CHK- prefix if present
        // 2. For RTN-669-1 or RPL-669-1 style, extract only the middle number (669)
        let cleanOrderId = (order.order_id || "").replace(/^CHK-/, "");
        if (cleanOrderId.startsWith("RTN-") || cleanOrderId.startsWith("RPL-")) {
            const parts = cleanOrderId.split("-");
            if (parts.length >= 2) {
                cleanOrderId = parts[1]; // Get the middle number
            }
        }

        // A gift goes to the receiver; the sender is the second number.
        const contact = deliveryContact(order);
        return {
            "ملاحظات": sheetNotes(order),
            "عدد القطع": totalQuantity(order),
            "يحتوي على ارجاع بضاعة؟": order.is_return || order.is_replacement ? "Y" : "N",
            "هاتف المستلم": cleanPhoneForExport(contact.phone),
            "تفاصيل العنوان": order.address_details || order.city || "",
            "شفرة المحافظة": govCode,
            "أسم المستلم": contact.name,
            // `price` excludes delivery (see lib/order-money) — the courier must
            // collect price + delivery_fee, or the merchant eats the delivery.
            // A refund collects nothing: the label tells the driver what to pay.
            "المبلغ عراقي": doorCashAmounts(order).collect,
            "رقم الوصل": cleanOrderId,
            "كود الشحنة": "",
            "هاتف المستلم 2": cleanPhoneForExport(contact.secondary),
            "نوع البضاعة": productType(order),
        };
    });

    return {
        sheetName: "Orders",
        headers,
        rows,
        widths: [15, 10, 20, 15, 30, 15, 20, 15, 15, 15, 15, 15],
        filename: `prime_shipment_${today()}.xlsx`,
    };
}

/** Al-Waseet upload sheet. */
export function waseetSheet(orders: CourierSheetOrder[]): CourierSheet {
    const headers = [
        "اسم الزبون",
        "رقم الهاتف الاساسي",
        "رقم الهاتف الثانوي",
        "المحافظة",
        "المنطقة",
        "نوع البضاعه",
        "عدد القطع",
        "السعر مع التوصيل",
        "حجم الطلب",
        "الملاحظات",
        "نوع الطلب",
    ];

    const rows = orders.map((order) => {
        // A gift goes to the receiver; the sender is the second number.
        const contact = deliveryContact(order);
        return {
            "اسم الزبون": contact.name,
            "رقم الهاتف الاساسي": cleanPhoneForExport(contact.phone),
            "رقم الهاتف الثانوي": cleanPhoneForExport(contact.secondary),
            "المحافظة": governorateNameAr(order),
            "المنطقة": order.address_details || "",
            "نوع البضاعه": productType(order),
            "عدد القطع": totalQuantity(order),
            // What the courier collects; 0 on a refund, as on the label.
            "السعر مع التوصيل": doorCashAmounts(order).collect,
            "حجم الطلب": "عادي",
            "الملاحظات": sheetNotes(order),
            "نوع الطلب": "طلب جديد",
        };
    });

    return {
        sheetName: "الطلبات",
        headers,
        rows,
        widths: [20, 15, 15, 15, 20, 20, 10, 15, 12, 20, 12],
        filename: `waseet_shipment_${today()}.xlsx`,
    };
}

export function courierSheet(company: CourierCompany, orders: CourierSheetOrder[]): CourierSheet {
    return company === "prime" ? primeSheet(orders) : waseetSheet(orders);
}

/**
 * The sheet as an .xlsx workbook, opening right to left (Arabic columns read
 * from the right). The view does not change a cell, so courier uploads read it
 * as before. The caller passes the loaded `xlsx` module.
 */
export function courierWorkbook(XLSX: typeof XLSXTypes, sheet: CourierSheet): XLSXTypes.WorkBook {
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(sheet.rows, { header: sheet.headers });
    worksheet["!cols"] = sheet.widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.sheetName);
    workbook.Workbook = { ...workbook.Workbook, Views: [{ RTL: true }] };
    return workbook;
}
