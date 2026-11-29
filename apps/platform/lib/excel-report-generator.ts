"use client";

import type ExcelJS from "exceljs";
import { Order } from "@/lib/supabase";
import { exportReportStats } from "@/lib/export-report-stats";
import { orderListTotal } from "@/lib/order-money";
import {
    baghdadWallClock,
    orderPlace,
    reportFileName,
    reportItemsText,
    reportPaymentLabel,
    reportPeriodLabel,
    reportPlaceLabel,
    reportSourceLabel,
    reportStatusCounts,
    reportStatusLabel,
    type ReportLanguage,
} from "@/lib/order-report-text";

// ============================================
// TYPES
// ============================================

/**
 * `t` and `locale` are the app's: the workbook is written in the language the
 * merchant reads the app in, and an Arabic workbook opens right to left.
 */
export interface ExcelReportOptions extends ReportLanguage {
    title: string;
    dateRange: { from: string; to: string };
    reportType: "order_list" | "summary";
    orders: Order[];
}

// ============================================
// COLOR CONSTANTS
// ============================================

const COLORS = {
    headerBg: "FF1E1E1E",        // Dark charcoal
    headerText: "FFEFFF00",      // Neon yellow
    headerBorder: "FF3A3A3A",
    white: "FFFFFFFF",
    lightGray: "FFF8F8F8",
    border: "FFE5E5E5",
    text: "FF333333",
    textMuted: "FF888888",
    accent: "FFEFFF00",
    // Status backgrounds
    statusNewBg: "FFDBEAFE",
    statusNewText: "FF1E40AF",
    statusContactedBg: "FFEDE9FE",
    statusContactedText: "FF5B21B6",
    statusConfirmedBg: "FFD1FAE5",
    statusConfirmedText: "FF065F46",
    statusInTransitBg: "FFFED7AA",
    statusInTransitText: "FF9A3412",
    statusDeliveredBg: "FFDCFCE7",
    statusDeliveredText: "FF166534",
    statusCompletedBg: "FFCCFBF1",
    statusCompletedText: "FF115E59",
    statusRejectedBg: "FFFEE2E2",
    statusRejectedText: "FF991B1B",
    statusCancelledBg: "FFF3F4F6",
    statusCancelledText: "FF4B5563",
    statusNoResponseBg: "FFFEF3C7",
    statusNoResponseText: "FF92400E",
    statusReturnBg: "FFFFEDD5",
    statusReturnText: "FF9A3412",
    // KPI colors
    kpiBlueBg: "FFDBEAFE",
    kpiGreenBg: "FFDCFCE7",
    kpiAmberBg: "FFFEF3C7",
    kpiRedBg: "FFFEE2E2",
    kpiPurpleBg: "FFEDE9FE",
};

const STATUS_STYLE_MAP: Record<string, { bg: string; text: string }> = {
    new: { bg: COLORS.statusNewBg, text: COLORS.statusNewText },
    contacted: { bg: COLORS.statusContactedBg, text: COLORS.statusContactedText },
    confirmed: { bg: COLORS.statusConfirmedBg, text: COLORS.statusConfirmedText },
    in_transit: { bg: COLORS.statusInTransitBg, text: COLORS.statusInTransitText },
    delivered: { bg: COLORS.statusDeliveredBg, text: COLORS.statusDeliveredText },
    completed: { bg: COLORS.statusCompletedBg, text: COLORS.statusCompletedText },
    rejected: { bg: COLORS.statusRejectedBg, text: COLORS.statusRejectedText },
    cancelled: { bg: COLORS.statusCancelledBg, text: COLORS.statusCancelledText },
    no_response: { bg: COLORS.statusNoResponseBg, text: COLORS.statusNoResponseText },
    return_pending: { bg: COLORS.statusReturnBg, text: COLORS.statusReturnText },
    refund_delivered: { bg: COLORS.statusCompletedBg, text: COLORS.statusCompletedText },
    refund_failed: { bg: COLORS.statusRejectedBg, text: COLORS.statusRejectedText },
    pending_checkout: { bg: COLORS.statusContactedBg, text: COLORS.statusContactedText },
};

// ============================================
// NUMBER FORMATS
// ============================================

/**
 * Numbers stay numbers, so the merchant can sort, filter and add them up:
 * whole dinars with separators (the column header names the currency), rates
 * as percentages, dates as Baghdad dates, day first as Iraq writes them.
 */
const WHOLE = "#,##0";
const PERCENT = "0.0%";
const DATE_TIME = "dd/mm/yyyy hh:mm";

/** A cell's own text inside a number format: quoted, with any quote dropped. */
function formatText(text: string): string {
    return `"${text.replace(/"/g, "")}"`;
}

/** A KPI amount with its currency: «1,250,000 د.ع», "IQD 1,250,000". */
function moneyFormat({ locale }: ReportLanguage): string {
    return locale === "ar" ? `${WHOLE}${formatText(" د.ع")}` : `${formatText("IQD ")}${WHOLE}`;
}

// ============================================
// HELPER
// ============================================

function applyHeaderStyle(row: ExcelJS.Row, columnCount: number) {
    row.height = 28;
    row.eachCell((cell, colNumber) => {
        if (colNumber <= columnCount) {
            cell.font = { bold: true, color: { argb: COLORS.headerText }, size: 10, name: "Segoe UI" };
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.headerBg } };
            cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
            cell.border = {
                bottom: { style: "medium", color: { argb: COLORS.accent } },
            };
        }
    });
}

function applyDataRowStyle(row: ExcelJS.Row, columnCount: number, isAlt: boolean) {
    row.height = 22;
    row.eachCell((cell, colNumber) => {
        if (colNumber <= columnCount) {
            cell.font = { size: 10, name: "Segoe UI", color: { argb: COLORS.text } };
            cell.alignment = { vertical: "middle", wrapText: false };
            if (isAlt) {
                cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.lightGray } };
            }
            cell.border = {
                bottom: { style: "thin", color: { argb: COLORS.border } },
            };
        }
    });
}

function applyStatusStyle(cell: ExcelJS.Cell, status: string) {
    const style = STATUS_STYLE_MAP[status];
    if (style) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: style.bg } };
        cell.font = { bold: true, size: 10, name: "Segoe UI", color: { argb: style.text } };
        cell.alignment = { vertical: "middle", horizontal: "center" };
    }
}

function applyTotalRowStyle(row: ExcelJS.Row) {
    row.height = 26;
    row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.kpiGreenBg } };
        cell.font = { bold: true, size: 10, name: "Segoe UI", color: { argb: COLORS.text } };
        cell.border = { top: { style: "medium", color: { argb: COLORS.accent } } };
    });
}

/** A column's letter, for formulas: 1 → A. The sheets here stay under 26 columns. */
function columnLetter(column: number): string {
    return String.fromCharCode(64 + column);
}

/** Only the share of a known whole: a rate over no orders is left empty, not 0%. */
function shareOf(part: number, whole: number): number | null {
    return whole > 0 ? part / whole : null;
}

// ============================================
// EXCEL GENERATION
// ============================================

/** The report workbook, built without touching the page, so it can be checked in a test. */
export async function buildExcelReport(options: ExcelReportOptions): Promise<ExcelJS.Workbook> {
    const { default: ExcelJSLib } = await import("exceljs");

    const { title, dateRange, reportType, orders, t, locale } = options;
    const language: ReportLanguage = { t, locale };
    const rightToLeft = locale === "ar";
    const workbook = new ExcelJSLib.Workbook();
    workbook.creator = "Fermi";
    workbook.created = new Date();
    // The totals are SUBTOTAL formulas that follow the sheet's filters; the
    // values written with them are for viewers that do not calculate.
    workbook.calcProperties.fullCalcOnLoad = true;

    const {
        byPayment, byCity, totalRevenue, totalDeliveryFees, customersPaid,
        delivered, rejected, avgOrderValue,
    } = exportReportStats(orders);

    const period = reportPeriodLabel(dateRange, locale);
    const money = moneyFormat(language);

    // ============================================
    // SHEET 1: SUMMARY
    // ============================================
    const summarySheet = workbook.addWorksheet(t("orders.export.file.summary"), {
        properties: { tabColor: { argb: "FF1E1E1E" } },
        views: [{ rightToLeft, showGridLines: false }],
    });

    // Title row
    summarySheet.mergeCells("A1:F1");
    const titleCell = summarySheet.getCell("A1");
    titleCell.value = "FERMI";
    titleCell.font = { bold: true, size: 24, color: { argb: COLORS.headerText }, name: "Segoe UI" };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.headerBg } };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    summarySheet.getRow(1).height = 45;

    // Subtitle row
    summarySheet.mergeCells("A2:F2");
    const subtitleCell = summarySheet.getCell("A2");
    subtitleCell.value = period ? `${title} — ${period}` : title;
    subtitleCell.font = { size: 11, color: { argb: COLORS.textMuted }, name: "Segoe UI" };
    subtitleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.headerBg } };
    subtitleCell.alignment = { horizontal: "center", vertical: "middle" };
    summarySheet.getRow(2).height = 25;

    // Accent bar
    summarySheet.mergeCells("A3:F3");
    const accentCell = summarySheet.getCell("A3");
    accentCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.accent } };
    summarySheet.getRow(3).height = 4;

    // KPI Section Header
    summarySheet.getRow(5).height = 22;
    summarySheet.getCell("A5").value = t("orders.export.file.keyNumbers");
    summarySheet.getCell("A5").font = { bold: true, size: 11, color: { argb: COLORS.text }, name: "Segoe UI" };

    // KPI Cards (using cells). The average is revenue per earned order, without
    // the delivery fee like the revenue beside it: «الإيراد لكل طلب», not
    // «متوسط الطلب», which read as the order card's total with delivery.
    const kpiData: { label: string; value: number | null; numFmt: string; bg: string }[] = [
        { label: t("orders.export.file.orders"), value: orders.length, numFmt: WHOLE, bg: COLORS.kpiBlueBg },
        { label: t("orders.export.file.revenue"), value: totalRevenue, numFmt: money, bg: COLORS.kpiGreenBg },
        { label: t("orders.export.file.deliveryRate"), value: shareOf(delivered, delivered + rejected), numFmt: PERCENT, bg: COLORS.kpiGreenBg },
        { label: t("orders.export.file.rejectionRate"), value: shareOf(rejected, delivered + rejected), numFmt: PERCENT, bg: COLORS.kpiRedBg },
        { label: t("orders.export.file.revenuePerOrder"), value: Math.round(avgOrderValue), numFmt: money, bg: COLORS.kpiPurpleBg },
    ];

    // KPI Labels Row
    const labelRow = summarySheet.getRow(6);
    labelRow.height = 20;
    kpiData.forEach((kpi, i) => {
        const cell = labelRow.getCell(i + 1);
        cell.value = kpi.label;
        cell.font = { size: 8, color: { argb: COLORS.textMuted }, name: "Segoe UI" };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: kpi.bg } };
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = {
            top: { style: "thin", color: { argb: COLORS.border } },
            left: { style: "thin", color: { argb: COLORS.border } },
            right: { style: "thin", color: { argb: COLORS.border } },
        };
    });

    // KPI Values Row
    const valueRow = summarySheet.getRow(7);
    valueRow.height = 30;
    kpiData.forEach((kpi, i) => {
        const cell = valueRow.getCell(i + 1);
        cell.value = kpi.value;
        cell.numFmt = kpi.numFmt;
        cell.font = { bold: true, size: 16, color: { argb: COLORS.text }, name: "Segoe UI" };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: kpi.bg } };
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = {
            bottom: { style: "thin", color: { argb: COLORS.border } },
            left: { style: "thin", color: { argb: COLORS.border } },
            right: { style: "thin", color: { argb: COLORS.border } },
        };
    });

    // What "revenue" means here, under the numbers that use it.
    summarySheet.mergeCells("A8:F8");
    const noteCell = summarySheet.getCell("A8");
    noteCell.value = t("orders.export.file.revenueNote");
    noteCell.font = { italic: true, size: 9, color: { argb: COLORS.textMuted }, name: "Segoe UI" };

    // Status Breakdown
    const statusStartRow = 10;
    summarySheet.getCell(`A${statusStartRow}`).value = t("orders.export.file.byStatus");
    summarySheet.getCell(`A${statusStartRow}`).font = { bold: true, size: 11, color: { argb: COLORS.text }, name: "Segoe UI" };

    const statusHeaderRow = summarySheet.getRow(statusStartRow + 1);
    [t("orders.export.file.status"), t("orders.export.file.orders"), t("orders.export.file.share")].forEach((header, i) => {
        statusHeaderRow.getCell(i + 1).value = header;
    });
    applyHeaderStyle(statusHeaderRow, 3);

    const statusCounts = reportStatusCounts(orders, locale);
    statusCounts.forEach((line, i) => {
        const row = summarySheet.getRow(statusStartRow + 2 + i);
        row.getCell(1).value = line.label;
        row.getCell(2).value = line.count;
        row.getCell(2).numFmt = WHOLE;
        row.getCell(3).value = shareOf(line.count, orders.length);
        row.getCell(3).numFmt = PERCENT;
        applyDataRowStyle(row, 3, i % 2 === 1);
        applyStatusStyle(row.getCell(1), line.status);
    });

    // Payment Breakdown
    const paymentStartRow = statusStartRow + 2 + statusCounts.length + 2;
    summarySheet.getCell(`A${paymentStartRow}`).value = t("orders.export.file.byPayment");
    summarySheet.getCell(`A${paymentStartRow}`).font = { bold: true, size: 11, color: { argb: COLORS.text }, name: "Segoe UI" };

    const paymentHeaderRow = summarySheet.getRow(paymentStartRow + 1);
    [t("orders.export.file.payment"), t("orders.export.file.orders"), t("orders.export.file.revenueIqd")].forEach((header, i) => {
        paymentHeaderRow.getCell(i + 1).value = header;
    });
    applyHeaderStyle(paymentHeaderRow, 3);

    const sortedPayments = Object.entries(byPayment).sort((a, b) => b[1].count - a[1].count);
    sortedPayments.forEach(([status, data], i) => {
        const row = summarySheet.getRow(paymentStartRow + 2 + i);
        row.getCell(1).value = reportPaymentLabel(status, t);
        row.getCell(2).value = data.count;
        row.getCell(2).numFmt = WHOLE;
        row.getCell(3).value = data.revenue;
        row.getCell(3).numFmt = WHOLE;
        applyDataRowStyle(row, 3, i % 2 === 1);
    });

    // Set column widths for summary
    summarySheet.columns = [
        { width: 24 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 22 }, { width: 22 },
    ];

    // ============================================
    // SHEET 2: ORDERS
    // ============================================
    if (reportType === "order_list") {
        const ordersSheet = workbook.addWorksheet(t("orders.export.file.orders"), {
            properties: { tabColor: { argb: "FF3B82F6" } },
            views: [{ rightToLeft, state: "frozen", ySplit: 1 }],
        });

        // Wide enough for the longest order number: a 21-character one
        // («ABCDE-FGHIJK-12345678») was hidden behind the name beside it.
        const orderNumber = (order: Order) => order.order_id || order.id.slice(0, 8);
        const longestOrderNumber = orders.reduce((longest, order) => Math.max(longest, orderNumber(order).length), 0);
        const columns: { header: string; width: number }[] = [
            { header: t("orders.export.file.orderId"), width: Math.min(28, Math.max(14, longestOrderNumber + 2)) },
            { header: t("orders.export.file.customer"), width: 22 },
            { header: t("orders.export.file.phone"), width: 16 },
            { header: t("orders.export.file.governorate"), width: 16 },
            { header: t("orders.export.file.items"), width: 35 },
            { header: t("orders.export.file.deliveryIqd"), width: 14 },
            // What the customer pays, items after the discount plus delivery:
            // the amount the order card shows (lib/order-money orderListTotal).
            { header: t("orders.export.file.totalIqd"), width: 18 },
            { header: t("orders.export.file.status"), width: 16 },
            { header: t("orders.export.file.payment"), width: 18 },
            { header: t("orders.export.file.source"), width: 14 },
            { header: t("orders.export.file.date"), width: 17 },
        ];
        const DELIVERY_COLUMN = 6;
        const TOTAL_COLUMN = 7;
        const STATUS_COLUMN = 8;
        const DATE_COLUMN = 11;

        const headerRowOrders = ordersSheet.getRow(1);
        columns.forEach((column, i) => {
            headerRowOrders.getCell(i + 1).value = column.header;
        });
        applyHeaderStyle(headerRowOrders, columns.length);

        let deliveryTotal = 0;
        let listTotal = 0;
        orders.forEach((order, i) => {
            const row = ordersSheet.getRow(i + 2);
            // Total minus delivery is the items' price on every row, refunds included
            // (their fee is the pickup fee the shop keeps).
            const deliveryFee = Math.round(Number(order.delivery_fee) || 0);
            const total = orderListTotal(order);
            deliveryTotal += deliveryFee;
            listTotal += total;

            row.getCell(1).value = orderNumber(order);
            row.getCell(2).value = order.customer_name;
            // Phone as text to preserve format
            const phoneCell = row.getCell(3);
            phoneCell.value = order.phone || "";
            phoneCell.numFmt = "@"; // Text format
            row.getCell(4).value = reportPlaceLabel(orderPlace(order), language);
            row.getCell(5).value = reportItemsText(order, locale);
            row.getCell(DELIVERY_COLUMN).value = deliveryFee;
            row.getCell(DELIVERY_COLUMN).numFmt = WHOLE;
            row.getCell(TOTAL_COLUMN).value = total;
            row.getCell(TOTAL_COLUMN).numFmt = WHOLE;
            row.getCell(STATUS_COLUMN).value = reportStatusLabel(order, locale);
            row.getCell(9).value = reportPaymentLabel(order.payment_status, t);
            row.getCell(10).value = reportSourceLabel(order.source, t);
            row.getCell(DATE_COLUMN).value = baghdadWallClock(order.created_at);
            row.getCell(DATE_COLUMN).numFmt = DATE_TIME;

            applyDataRowStyle(row, columns.length, i % 2 === 1);
            applyStatusStyle(row.getCell(STATUS_COLUMN), order.status);
        });

        ordersSheet.columns = columns.map((column) => ({ width: column.width }));

        if (orders.length > 0) {
            const lastRow = orders.length + 1;
            ordersSheet.autoFilter = {
                from: { row: 1, column: 1 },
                to: { row: lastRow, column: columns.length },
            };

            // Totals row: SUBTOTAL counts and adds up only the rows a filter
            // leaves visible, so filtering to «تم التوصيل» totals the delivered
            // orders. The first cell reads «المجموع (12)».
            const totalRow = ordersSheet.getRow(lastRow + 1);
            const sum = (column: number) => `SUBTOTAL(109,${columnLetter(column)}2:${columnLetter(column)}${lastRow})`;
            totalRow.getCell(1).value = { formula: `SUBTOTAL(103,A2:A${lastRow})`, result: orders.length };
            totalRow.getCell(DELIVERY_COLUMN).value = { formula: sum(DELIVERY_COLUMN), result: deliveryTotal };
            totalRow.getCell(TOTAL_COLUMN).value = { formula: sum(TOTAL_COLUMN), result: listTotal };
            applyTotalRowStyle(totalRow);
            totalRow.getCell(1).numFmt = `${formatText(`${t("orders.export.file.total")} (`)}0${formatText(")")}`;
            totalRow.getCell(DELIVERY_COLUMN).numFmt = WHOLE;
            totalRow.getCell(TOTAL_COLUMN).numFmt = WHOLE;
        }
    }

    // ============================================
    // SHEET 3: GOVERNORATES
    // ============================================

    if (byCity.length > 0) {
        const citySheet = workbook.addWorksheet(t("orders.export.file.governorates"), {
            properties: { tabColor: { argb: "FF10B981" } },
            views: [{ rightToLeft, state: "frozen", ySplit: 1 }],
        });

        const cityHeaders = [
            t("orders.export.file.governorate"),
            t("orders.export.file.orders"),
            t("orders.export.file.delivered"),
            t("orders.export.file.rejected"),
            t("orders.export.file.deliveryRate"),
            t("orders.export.file.revenueIqd"),
        ];
        const cityHeaderRow = citySheet.getRow(1);
        cityHeaders.forEach((header, i) => {
            cityHeaderRow.getCell(i + 1).value = header;
        });
        applyHeaderStyle(cityHeaderRow, cityHeaders.length);

        byCity.forEach((city, i) => {
            const row = citySheet.getRow(i + 2);
            row.getCell(1).value = reportPlaceLabel(city.city, language);
            row.getCell(2).value = city.total;
            row.getCell(3).value = city.delivered;
            row.getCell(4).value = city.rejected;
            row.getCell(5).value = shareOf(city.delivered, city.delivered + city.rejected);
            row.getCell(5).numFmt = PERCENT;
            row.getCell(6).value = city.revenue;
            row.getCell(6).numFmt = WHOLE;

            applyDataRowStyle(row, cityHeaders.length, i % 2 === 1);

            // Delivery rate as the PDF colors it: green from 85%, amber from 70%,
            // red below, 0% included; no color while nothing was delivered or refused.
            const rateCell = row.getCell(5);
            rateCell.alignment = { horizontal: "center", vertical: "middle" };
            rateCell.font = { bold: true, size: 10, name: "Segoe UI" };
            if (city.delivered + city.rejected > 0) {
                const rateStyle = city.deliveryRate >= 85
                    ? { bg: COLORS.statusDeliveredBg, text: COLORS.statusDeliveredText }
                    : city.deliveryRate >= 70
                        ? { bg: COLORS.statusNoResponseBg, text: COLORS.statusNoResponseText }
                        : { bg: COLORS.statusRejectedBg, text: COLORS.statusRejectedText };
                rateCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: rateStyle.bg } };
                rateCell.font.color = { argb: rateStyle.text };
            }
        });

        // Totals row, following the sheet's filter like the orders sheet's.
        const lastCityRow = byCity.length + 1;
        const totalRowNumber = lastCityRow + 1;
        const sum = (column: string) => `SUBTOTAL(109,${column}2:${column}${lastCityRow})`;
        const cityTotalRow = citySheet.getRow(totalRowNumber);
        cityTotalRow.getCell(1).value = t("orders.export.file.total");
        cityTotalRow.getCell(2).value = { formula: sum("B"), result: orders.length };
        cityTotalRow.getCell(3).value = { formula: sum("C"), result: delivered };
        cityTotalRow.getCell(4).value = { formula: sum("D"), result: rejected };
        const shipped = delivered + rejected;
        cityTotalRow.getCell(5).value = {
            formula: `IF(C${totalRowNumber}+D${totalRowNumber}>0,C${totalRowNumber}/(C${totalRowNumber}+D${totalRowNumber}),"")`,
            result: shipped > 0 ? delivered / shipped : "",
        };
        cityTotalRow.getCell(6).value = { formula: sum("F"), result: totalRevenue };
        applyTotalRowStyle(cityTotalRow);
        cityTotalRow.getCell(5).numFmt = PERCENT;
        cityTotalRow.getCell(6).numFmt = WHOLE;

        citySheet.columns = [
            { width: 22 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 16 }, { width: 18 },
        ];

        citySheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: lastCityRow, column: cityHeaders.length },
        };
    }

    // ============================================
    // SHEET 4: FINANCES
    // ============================================
    const financeSheet = workbook.addWorksheet(t("orders.export.file.finances"), {
        properties: { tabColor: { argb: "FF22C55E" } },
        views: [{ rightToLeft, showGridLines: false }],
    });

    // Title
    financeSheet.mergeCells("A1:C1");
    const finTitleCell = financeSheet.getCell("A1");
    finTitleCell.value = t("orders.export.file.financeTitle");
    finTitleCell.font = { bold: true, size: 14, color: { argb: COLORS.headerText }, name: "Segoe UI" };
    finTitleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.headerBg } };
    finTitleCell.alignment = { horizontal: "center", vertical: "middle" };
    financeSheet.getRow(1).height = 35;

    financeSheet.mergeCells("A2:C2");
    const finSubCell = financeSheet.getCell("A2");
    finSubCell.value = period;
    finSubCell.font = { size: 9, color: { argb: COLORS.textMuted }, name: "Segoe UI" };
    finSubCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.headerBg } };
    finSubCell.alignment = { horizontal: "center", vertical: "middle" };

    type FinanceLine =
        | { kind: "value"; label: string; value: number | null; numFmt: string; bold: boolean }
        | { kind: "heading"; label: string }
        | { kind: "gap" };
    const finItems: FinanceLine[] = [
        { kind: "value", label: t("orders.export.file.revenue"), value: totalRevenue, numFmt: money, bold: true },
        { kind: "value", label: t("orders.export.file.orders"), value: orders.length, numFmt: WHOLE, bold: false },
        { kind: "value", label: t("orders.export.file.revenuePerOrder"), value: Math.round(avgOrderValue), numFmt: money, bold: false },
        { kind: "value", label: t("orders.export.file.deliveryFees"), value: totalDeliveryFees, numFmt: money, bold: false },
        { kind: "value", label: t("orders.export.file.customersPaid"), value: customersPaid, numFmt: money, bold: true },
        { kind: "gap" },
        { kind: "heading", label: t("orders.export.file.deliveryTitle") },
        { kind: "value", label: t("orders.export.file.delivered"), value: delivered, numFmt: WHOLE, bold: false },
        { kind: "value", label: t("orders.export.file.rejected"), value: rejected, numFmt: WHOLE, bold: false },
        { kind: "value", label: t("orders.export.file.deliveryRate"), value: shareOf(delivered, delivered + rejected), numFmt: PERCENT, bold: false },
        { kind: "value", label: t("orders.export.file.rejectionRate"), value: shareOf(rejected, delivered + rejected), numFmt: PERCENT, bold: false },
    ];

    finItems.forEach((item, i) => {
        const row = financeSheet.getRow(i + 4);
        row.height = 24;
        if (item.kind === "gap") return;
        row.getCell(1).value = item.label;
        if (item.kind === "heading") {
            row.getCell(1).font = { bold: true, size: 11, name: "Segoe UI", color: { argb: COLORS.headerText } };
            for (const column of [1, 2, 3]) {
                row.getCell(column).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.headerBg } };
            }
            return;
        }
        row.getCell(2).value = item.value;
        row.getCell(2).numFmt = item.numFmt;
        row.getCell(1).font = { bold: item.bold, size: item.bold ? 11 : 10, name: "Segoe UI", color: { argb: COLORS.text } };
        row.getCell(2).font = { bold: item.bold, size: item.bold ? 12 : 10, name: "Segoe UI", color: { argb: COLORS.text } };
        if (item.bold) {
            row.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.kpiGreenBg } };
            row.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.kpiGreenBg } };
        }
    });

    const financeNoteRow = financeSheet.getRow(finItems.length + 5);
    financeNoteRow.getCell(1).value = t("orders.export.file.revenueNote");
    financeNoteRow.getCell(1).font = { italic: true, size: 9, color: { argb: COLORS.textMuted }, name: "Segoe UI" };

    financeSheet.columns = [
        { width: 34 }, { width: 22 }, { width: 15 },
    ];

    return workbook;
}

export async function generateExcelReport(options: ExcelReportOptions): Promise<void> {
    const workbook = await buildExcelReport(options);

    // ============================================
    // SAVE FILE
    // ============================================
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = reportFileName("xlsx");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
