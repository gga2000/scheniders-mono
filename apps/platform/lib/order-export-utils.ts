"use client";

import { Order } from "@/lib/supabase";
import { csvCell, tsvCell } from "@/lib/customer-csv";
import { cleanPhoneForExport } from "@/lib/export-utils";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { orderListTotal } from "@/lib/order-money";
import {
    orderPlace,
    reportItemsText,
    reportPaymentLabel,
    reportPlaceLabel,
    reportStatusLabel,
    type ReportLanguage,
    type ReportTranslate,
} from "@/lib/order-report-text";

/**
 * Order Export Utilities
 * 
 * Functions for exporting orders to various formats (CSV, Excel).
 * Extracted from use-orders.ts for better organization.
 */

// =============================================
// EXPORT HEADERS
// =============================================

/**
 * The orders CSV's columns, in the language the merchant reads the app in
 * (it was English, with status and payment as raw codes such as "no_response").
 */
export function orderExportHeaders(t: ReportTranslate): string[] {
    return [
        t("orders.export.file.orderId"),
        t("orders.export.file.customer"),
        t("orders.export.file.phone"),
        t("orders.export.file.governorate"),
        t("orders.export.file.address"),
        t("orders.export.file.items"),
        t("orders.export.file.deliveryIqd"),
        t("orders.export.file.totalIqd"),
        t("orders.export.file.status"),
        t("orders.export.file.payment"),
        t("orders.export.file.date"),
    ];
}

// =============================================
// ROW FORMATTING
// =============================================

/**
 * An order as a CSV row, under orderExportHeaders. The total is what the
 * customer pays, items after the discount plus delivery, as the order card
 * shows it (lib/order-money orderListTotal); it was the items alone. Amounts
 * stay numbers, so a spreadsheet can add them up.
 */
export function formatOrderRow(order: Order, language: ReportLanguage): (string | number)[] {
    const { t, locale } = language;
    const place = orderPlace(order);
    return [
        order.order_id,
        order.customer_name,
        cleanPhoneForExport(order.phone),
        place ? reportPlaceLabel(place, language) : "",
        order.address_details || "",
        reportItemsText(order, locale),
        Math.round(Number(order.delivery_fee) || 0),
        orderListTotal(order),
        reportStatusLabel(order, locale),
        reportPaymentLabel(order.payment_status, t),
        new Date(order.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Baghdad" }),
    ];
}

/** A number is data, never a formula: a refund's «-40000» must not gain the text guard's quote. */
function cellText(value: string | number, quote: (text: string) => string): string {
    return typeof value === "number" ? String(value) : quote(value);
}

// =============================================
// FILE DOWNLOAD UTILITIES
// =============================================

/**
 * Trigger a file download in the browser
 */
export function downloadFile(
    content: string,
    filename: string,
    mimeType: string
): void {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

/**
 * Generate filename with date suffix
 */
export function generateExportFilename(
    prefix: string,
    extension: string
): string {
    const dateSuffix = new Date().toISOString().split("T")[0];
    return `${prefix}_${dateSuffix}.${extension}`;
}

// =============================================
// EXPORT FUNCTIONS
// =============================================

/**
 * Quote a value for CSV.
 *
 * Cells were wrapped in quotes without escaping the quotes inside them, so a
 * single `"` in a customer name or address ended the field early and shifted
 * every remaining column on that row. No live order contains one today, which is
 * why it had not surfaced, but 11 real orders do contain newlines — those are
 * only safe because the value is quoted, so the quoting has to be correct.
 * RFC 4180: double the quote character.
 */
/**
 * Export orders to CSV format
 */
export function exportOrdersToCSV(orders: Order[], language: ReportLanguage): {
    success: boolean;
    count: number;
} {
    const rows = orders.map((order) => formatOrderRow(order, language));

    const csvContent = [
        orderExportHeaders(language.t).map(csvCell).join(","),
        ...rows.map((row) => row.map((cell) => cellText(cell, csvCell)).join(",")),
    ].join("\n");

    // The byte-order mark makes Excel read the file as UTF-8; without it
    // every Arabic name opened as broken characters.
    downloadFile(
        "\uFEFF" + csvContent,
        generateExportFilename("orders_export", "csv"),
        "text/csv"
    );

    return { success: true, count: orders.length };
}

/**
 * Export orders to Excel-compatible TSV format
 */
export function exportOrdersToExcel(orders: Order[], language: ReportLanguage): {
    success: boolean;
    count: number;
} {
    const rows = orders.map((order) => formatOrderRow(order, language));

    const tsvContent = [
        orderExportHeaders(language.t).map(tsvCell).join("\t"),
        ...rows.map((row) => row.map((cell) => cellText(cell, tsvCell)).join("\t")),
    ].join("\n");

    downloadFile(
        tsvContent,
        generateExportFilename("orders_export", "xls"),
        "application/vnd.ms-excel"
    );

    return { success: true, count: orders.length };
}

/**
 * Export orders in specified format
 */
export function exportOrders(
    orders: Order[],
    language: ReportLanguage,
    format: "csv" | "xlsx" = "csv"
): { success: boolean; count: number } {
    if (format === "csv") {
        return exportOrdersToCSV(orders, language);
    }
    return exportOrdersToExcel(orders, language);
}

// =============================================
// DELIVERY EXPORT FORMAT
// =============================================

export const DELIVERY_EXPORT_HEADERS = [
    "الرقم",
    "اسم العميل",
    "رقم الهاتف",
    "المحافظة",
    "العنوان",
    "المنتجات",
    "المبلغ",
];

/**
 * Format order for delivery company export
 */
export function formatDeliveryRow(
    order: Order,
    index: number
): (string | number)[] {
    return [
        index + 1,
        order.customer_name,
        cleanPhoneForExport(order.phone),
        order.city || "",
        order.address_details || "",
        mergeOrderItems(order.items).map((i) => i.name).join("، ") || "",
        order.price,
    ];
}

/**
 * Export orders for delivery company (Arabic format)
 */
export function exportForDelivery(orders: Order[]): {
    success: boolean;
    count: number;
} {
    const rows = orders.map((order, i) => formatDeliveryRow(order, i));

    const csvContent = [
        DELIVERY_EXPORT_HEADERS.join(","),
        ...rows.map((row) => row.map(csvCell).join(",")),
    ].join("\n");

    // Add UTF-8 BOM for Arabic support
    const BOM = "\uFEFF";
    downloadFile(
        BOM + csvContent,
        generateExportFilename("delivery_orders", "csv"),
        "text/csv"
    );

    return { success: true, count: orders.length };
}
