"use client";

import type { jsPDF, TextOptionsLight } from "jspdf";
import type { CellDef, CellInput, HAlignType, Styles, Table } from "jspdf-autotable";
import { Order } from "@/lib/supabase";
import type { Locale } from "@/lib/i18n";
import { formatCount, formatIQDText } from "@/lib/utils";
import { exportReportStats } from "@/lib/export-report-stats";
import { orderListTotal } from "@/lib/order-money";
import {
    orderPlace,
    reportFileName,
    reportItemsText,
    reportMadeAt,
    reportOrderDay,
    reportPaymentLabel,
    reportPeriodLabel,
    reportPlaceLabel,
    reportStatusCounts,
    reportStatusLabel,
    type ReportLanguage,
} from "@/lib/order-report-text";

// ============================================
// TYPES
// ============================================

/**
 * `t` and `locale` are the app's: the report is written in the language the
 * merchant reads the app in, and an Arabic report reads right to left.
 */
export interface PDFReportOptions extends ReportLanguage {
    title: string;
    dateRange: { from: string; to: string };
    reportType: "order_list" | "summary";
    orders: Order[];
}

/** The report's two font files (TrueType), as the binary strings jsPDF's file store takes. */
export interface ReportFonts {
    regular: string;
    bold: string;
}

// ============================================
// FONT
// ============================================

/**
 * Noto Sans Arabic (OFL, beside the files) writes Arabic and Latin. jsPDF's
 * built-in Helvetica has no Arabic, so every customer name, item and
 * governorate printed as broken symbols, in the English report too.
 */
const FONT = "NotoSansArabic";
const FONT_FILES = {
    regular: "/fonts/noto-sans-arabic/NotoSansArabic-Regular.ttf",
    bold: "/fonts/noto-sans-arabic/NotoSansArabic-Bold.ttf",
} as const;

function binaryString(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let text = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
        text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return text;
}

async function fetchFontFile(url: string): Promise<string> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Report font ${url} answered ${response.status}`);
    return binaryString(await response.arrayBuffer());
}

let fontsLoading: Promise<ReportFonts> | null = null;

/** Fetched once per page load, when the first PDF is made; a failed fetch is tried again next time. */
function loadReportFonts(): Promise<ReportFonts> {
    fontsLoading ??= Promise.all([fetchFontFile(FONT_FILES.regular), fetchFontFile(FONT_FILES.bold)])
        .then(([regular, bold]) => ({ regular, bold }))
        .catch((error: unknown) => {
            fontsLoading = null;
            throw error;
        });
    return fontsLoading;
}

// ============================================
// TEXT DIRECTION
// ============================================

/**
 * Arabic and Hebrew letters, presentation forms included (jsPDF shapes Arabic
 * into them before the direction is read). Arabic-Indic digits are numbers.
 */
const RTL_LETTER = /[\u0590-\u05FF\u0600-\u065F\u066A-\u06EF\u06FA-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const LETTER = /\p{L}/u;

/**
 * A line's direction, as HTML's dir="auto" decides it: by its first letter.
 * A line with no letter (an amount, a percentage) takes the page's.
 */
export function startsRightToLeft(text: string, pageRtl: boolean): boolean {
    for (const char of text) {
        if (RTL_LETTER.test(char)) return true;
        if (LETTER.test(char)) return false;
    }
    return pageRtl;
}

interface TextEvent {
    text: string | (string | [string, number, number])[];
    options?: TextOptionsLight;
}

/**
 * jsPDF draws a line in the order it is given unless told its direction, and
 * autoTable draws every cell through doc.text without options. Without this,
 * «تم التوصيل» printed letter-reversed and «ذي قار (الناصرية)» put its
 * brackets backwards. Every line now runs in its own direction and brackets
 * mirror in right-to-left text.
 */
function drawEveryLineInItsDirection(doc: jsPDF, pageRtl: boolean): void {
    doc.internal.events.subscribe("preProcessText", (event: TextEvent) => {
        const line = typeof event.text === "string"
            ? event.text
            : event.text.map((part) => (Array.isArray(part) ? part[0] : part)).join(" ");
        event.options = {
            ...event.options,
            isInputVisual: false,
            isOutputVisual: true,
            isInputRtl: startsRightToLeft(line, pageRtl),
            isOutputRtl: false,
            isSymmetricSwapping: true,
        };
    });
}

/**
 * An amount for the PDF: «40,000 د.ع», "IQD 40,000". The screen keeps «−5,000»
 * together with a bidi isolate, which jsPDF does not have, so a right-to-left
 * amount writes its minus after the digits: that draws it on their left,
 * where the screen shows it.
 */
export function pdfMoney(amount: number, locale: Locale): string {
    if (locale === "en") return formatIQDText(amount, "en");
    const whole = Math.round(amount);
    return `${formatCount(Math.abs(whole))}${whole < 0 ? "\u2212" : ""} د.ع`;
}

/** Keeps a product's count on the line of its name when a cell wraps («محفظة x1»). */
const NO_BREAK_SPACE = "\u00A0";

/**
 * An order number on the lines its column needs, broken after a hyphen:
 * «LF-1234567890-» over «ABCDEFGH». The table breaks a word too wide for its
 * cell wherever the width runs out, so long numbers (about 180 live orders
 * have 17 to 24 characters, in hyphenated parts) printed «LF-1234567890-A» over
 * «BCDEFGH». A number that fits stays on one line, and a part wider than the
 * column on its own is left for the table to break.
 */
export function breakAfterHyphens(id: string, width: number, measure: (text: string) => number): string {
    if (measure(id) <= width) return id;
    const parts = id
        .split("-")
        .map((part, index, all) => (index < all.length - 1 ? `${part}-` : part))
        .filter((part) => part !== "");
    const lines: string[] = [];
    let line = "";
    for (const part of parts) {
        if (line !== "" && measure(line + part) > width) {
            lines.push(line);
            line = part;
        } else {
            line += part;
        }
    }
    lines.push(line);
    return lines.join("\n");
}

/** A rate as the screens print it, "—" when nothing was decided yet. */
function percent(part: number, whole: number): string {
    return whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "—";
}

// ============================================
// COLOR PALETTE
// ============================================

type Rgb = [number, number, number];

const COLORS = {
    primary: [30, 30, 30] as Rgb,        // Near-black
    accent: [239, 255, 0] as Rgb,         // Neon yellow (brand)
    white: [255, 255, 255] as Rgb,
    mediumGray: [200, 200, 200] as Rgb,
    darkGray: [100, 100, 100] as Rgb,
    text: [40, 40, 40] as Rgb,
    textMuted: [120, 120, 120] as Rgb,
    // Status colors
    statusNew: [59, 130, 246] as Rgb,
    statusContacted: [139, 92, 246] as Rgb,
    statusConfirmed: [16, 185, 129] as Rgb,
    statusInTransit: [249, 115, 22] as Rgb,
    statusDelivered: [34, 197, 94] as Rgb,
    statusCompleted: [20, 184, 166] as Rgb,
    statusRejected: [239, 68, 68] as Rgb,
    statusCancelled: [107, 114, 128] as Rgb,
    statusNoResponse: [245, 158, 11] as Rgb,
    statusReturn: [249, 115, 22] as Rgb,
    // KPI card colors
    kpiBlue: [219, 234, 254] as Rgb,
    kpiGreen: [220, 252, 231] as Rgb,
    kpiRed: [254, 226, 226] as Rgb,
    kpiPurple: [237, 233, 254] as Rgb,
};

const STATUS_COLOR_MAP: Record<string, Rgb> = {
    new: COLORS.statusNew,
    contacted: COLORS.statusContacted,
    confirmed: COLORS.statusConfirmed,
    in_transit: COLORS.statusInTransit,
    delivered: COLORS.statusDelivered,
    completed: COLORS.statusCompleted,
    rejected: COLORS.statusRejected,
    cancelled: COLORS.statusCancelled,
    no_response: COLORS.statusNoResponse,
    return_pending: COLORS.statusReturn,
    refund_delivered: COLORS.statusCompleted,
    refund_failed: COLORS.statusRejected,
    pending_checkout: COLORS.statusContacted,
};

function statusCell(label: string, status: string): CellDef {
    return { content: label, styles: { textColor: STATUS_COLOR_MAP[status] ?? COLORS.darkGray, fontStyle: "bold" } };
}

/** Delivery rate in the governorate table: green from 85%, amber from 70%, red below. */
function rateCell(delivered: number, rejected: number): CellDef {
    const shipped = delivered + rejected;
    if (shipped === 0) return { content: "—" };
    const rate = (delivered / shipped) * 100;
    const color: Rgb = rate >= 85 ? [22, 101, 52] : rate >= 70 ? [146, 64, 14] : [153, 27, 27];
    return { content: percent(delivered, shipped), styles: { textColor: color, fontStyle: "bold" } };
}

// ============================================
// PDF GENERATION
// ============================================

interface ReportColumn {
    header: string;
    width?: number;
    /** Numbers line up on the right in both languages. */
    numeric?: boolean;
}

/** The report, built without touching the page, so it can be checked in a test. */
export async function buildPdfReport(options: PDFReportOptions, fonts: ReportFonts): Promise<jsPDF> {
    const [{ default: JsPDF, GState }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
    ]);

    const { title, dateRange, reportType, orders, t, locale } = options;
    const language: ReportLanguage = { t, locale };
    const rtl = locale === "ar";
    const stats = exportReportStats(orders);
    const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    doc.setProperties({ title, creator: "Fermi" });
    doc.addFileToVFS("NotoSansArabic-Regular.ttf", fonts.regular);
    doc.addFont("NotoSansArabic-Regular.ttf", FONT, "normal");
    doc.addFileToVFS("NotoSansArabic-Bold.ttf", fonts.bold);
    doc.addFont("NotoSansArabic-Bold.ttf", FONT, "bold");
    doc.setFont(FONT, "normal");
    drawEveryLineInItsDirection(doc, rtl);
    // Arabic reaches further above and below the line than Latin: at jsPDF's
    // 1.15 a final «ي» touched the phone number under the name.
    doc.setLineHeightFactor(1.3);

    // autoTable records where its last table ended on the doc, outside jsPDF's types.
    const lastTableEnd = () => (doc as unknown as { lastAutoTable: Pick<Table, "finalY"> }).lastAutoTable.finalY ?? 0;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;
    const contentWidth = pageWidth - margin * 2;
    /** Where a page's content starts, under its header band. */
    const contentTop = 40;
    /** Room kept free above the footer line. */
    const footerRoom = 18;

    // A line starts on the right in Arabic and on the left in English.
    const start = rtl ? pageWidth - margin : margin;
    const end = rtl ? margin : pageWidth - margin;
    const startAlign = rtl ? "right" : "left";
    const endAlign = rtl ? "left" : "right";
    /** Left-to-right drawing order: an Arabic table's first column is its rightmost. */
    const inReadingOrder = <T,>(cells: readonly T[]): T[] => (rtl ? [...cells].reverse() : [...cells]);

    const period = reportPeriodLabel(dateRange, locale);
    const madeAt = reportMadeAt(locale);

    /** The largest size up to `size` at which `text` fits in `width`. */
    const fitFontSize = (text: string, width: number, size: number): number => {
        let fitted = size;
        doc.setFontSize(fitted);
        while (fitted > 6 && doc.getTextWidth(text) > width) {
            fitted -= 0.5;
            doc.setFontSize(fitted);
        }
        return fitted;
    };

    // --- Page header helper ---
    const drawPageHeader = (pageTitle: string) => {
        doc.setFillColor(...COLORS.primary);
        doc.rect(0, 0, pageWidth, 28, "F");
        doc.setFillColor(...COLORS.accent);
        doc.rect(0, 28, pageWidth, 2, "F");
        doc.setFont(FONT, "bold");
        doc.setFontSize(14);
        doc.setTextColor(...COLORS.accent);
        doc.text(pageTitle, start, 18, { align: startAlign });
        doc.setFont(FONT, "normal");
        doc.setFontSize(8);
        doc.setTextColor(...COLORS.mediumGray);
        doc.text(period, end, 18, { align: endAlign });
        return contentTop;
    };

    const drawHeading = (text: string, y: number) => {
        doc.setFont(FONT, "bold");
        doc.setFontSize(11);
        doc.setTextColor(...COLORS.text);
        doc.text(text, start, y, { align: startAlign });
    };

    /**
     * jsPDF measures a cell's text for wrapping letter by letter, each Arabic
     * letter in its unjoined form, which is up to half as wide again as the
     * joined word it prints: «30 تشرين الثاني» measured 24.6mm and prints
     * 16.9mm, so Arabic cells broke into lines half empty. Joined before it
     * is measured, the text measures as it prints; jsPDF joins letters again
     * when it draws, and leaves joined ones as they are.
     */
    const joined = (cell: CellInput): CellInput => {
        if (typeof cell === "string") return doc.processArabic(cell);
        if (cell !== null && typeof cell === "object" && !Array.isArray(cell) && typeof cell.content === "string") {
            return { ...cell, content: doc.processArabic(cell.content) };
        }
        return cell;
    };

    const drawTable = (
        startY: number,
        columns: ReportColumn[],
        rows: CellInput[][],
        { fontSize, headFontSize, cellPadding, pageTitle }: {
            fontSize: number;
            headFontSize: number;
            cellPadding: Styles["cellPadding"];
            pageTitle: string;
        },
    ): number => {
        const textAlign: HAlignType = rtl ? "right" : "left";
        const columnStyles: Record<string, Partial<Styles>> = {};
        inReadingOrder(columns).forEach((column, index) => {
            columnStyles[index] = {
                ...(column.width ? { cellWidth: column.width } : {}),
                ...(column.numeric ? { halign: "right" } : {}),
            };
        });
        autoTable(doc, {
            startY,
            head: [inReadingOrder(columns.map((column) => joined(column.header)))],
            body: rows.map((row) => inReadingOrder(row.map(joined))),
            theme: "grid",
            margin: { left: margin, right: margin, top: contentTop, bottom: footerRoom },
            styles: {
                font: FONT,
                fontStyle: "normal",
                fontSize,
                cellPadding,
                lineColor: [230, 230, 230],
                lineWidth: 0.3,
                halign: textAlign,
            },
            headStyles: {
                fillColor: COLORS.primary,
                textColor: COLORS.accent,
                fontStyle: "bold",
                fontSize: headFontSize,
            },
            alternateRowStyles: {
                fillColor: [250, 250, 250],
            },
            columnStyles,
            didDrawPage(data) {
                // A table that runs onto another page gets the page's header there too.
                if (data.pageNumber > 1) drawPageHeader(t("orders.export.file.continued", { title: pageTitle }));
            },
        });
        return lastTableEnd();
    };

    // ============================================
    // PAGE 1: COVER PAGE
    // ============================================

    // Full dark background
    doc.setFillColor(...COLORS.primary);
    doc.rect(0, 0, pageWidth, pageHeight, "F");

    // Accent bar at top
    doc.setFillColor(...COLORS.accent);
    doc.rect(0, 0, pageWidth, 4, "F");

    // Accent stripe decorative element
    doc.setFillColor(...COLORS.accent);
    doc.setGState(new GState({ opacity: 0.08 }));
    doc.rect(0, 80, pageWidth, 60, "F");
    doc.setGState(new GState({ opacity: 1 }));

    // Company name
    doc.setFont(FONT, "bold");
    doc.setFontSize(42);
    doc.setTextColor(...COLORS.accent);
    doc.text("FERMI", pageWidth / 2, 105, { align: "center" });

    // Report title
    doc.setFontSize(16);
    doc.setTextColor(...COLORS.white);
    doc.setFont(FONT, "normal");
    doc.text(title, pageWidth / 2, 120, { align: "center" });

    // Period
    doc.setFontSize(12);
    doc.setTextColor(...COLORS.mediumGray);
    doc.text(period, pageWidth / 2, 132, { align: "center" });

    // Stats preview on cover
    const coverStatsY = 170;
    const statBoxWidth = contentWidth / 3;

    const coverStats = inReadingOrder([
        { label: t("orders.export.file.orders"), value: formatCount(stats.total) },
        { label: t("orders.export.file.revenue"), value: pdfMoney(stats.totalRevenue, locale) },
        { label: t("orders.export.file.deliveryRate"), value: percent(stats.delivered, stats.delivered + stats.rejected) },
    ]);

    coverStats.forEach((stat, i) => {
        const x = margin + i * statBoxWidth;

        // Stat value
        doc.setFont(FONT, "bold");
        fitFontSize(stat.value, statBoxWidth - 6, 28);
        doc.setTextColor(...COLORS.accent);
        doc.text(stat.value, x + statBoxWidth / 2, coverStatsY, { align: "center" });

        // Stat label
        doc.setFont(FONT, "normal");
        doc.setFontSize(9);
        doc.setTextColor(...COLORS.mediumGray);
        doc.text(stat.label, x + statBoxWidth / 2, coverStatsY + 10, { align: "center" });
    });

    // Footer bar on cover
    doc.setFillColor(...COLORS.accent);
    doc.rect(0, pageHeight - 4, pageWidth, 4, "F");

    // When it was made
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.darkGray);
    doc.text(t("orders.export.file.madeAt", { date: madeAt }), pageWidth / 2, pageHeight - 10, { align: "center" });

    // ============================================
    // PAGE 2: SUMMARY
    // ============================================
    doc.addPage();
    const summaryTitle = t("orders.export.file.summary");
    let y = drawPageHeader(summaryTitle);

    // KPI Cards Row
    const kpiCards = inReadingOrder([
        { label: t("orders.export.file.orders"), value: formatCount(stats.total), bg: COLORS.kpiBlue, color: [30, 64, 175] as Rgb },
        { label: t("orders.export.file.revenue"), value: pdfMoney(stats.totalRevenue, locale), bg: COLORS.kpiGreen, color: [22, 101, 52] as Rgb },
        { label: t("orders.export.file.deliveryRate"), value: percent(stats.delivered, stats.delivered + stats.rejected), bg: COLORS.kpiGreen, color: [22, 101, 52] as Rgb },
        { label: t("orders.export.file.rejectionRate"), value: percent(stats.rejected, stats.delivered + stats.rejected), bg: COLORS.kpiRed, color: [153, 27, 27] as Rgb },
        { label: t("orders.export.file.revenuePerOrder"), value: pdfMoney(stats.avgOrderValue, locale), bg: COLORS.kpiPurple, color: [88, 28, 135] as Rgb },
    ]);

    const kpiCardWidth = (contentWidth - 8) / 5; // 4 gaps of 2mm
    const kpiCardHeight = 28;

    kpiCards.forEach((card, i) => {
        const x = margin + i * (kpiCardWidth + 2);

        // Card background
        doc.setFillColor(...card.bg);
        doc.roundedRect(x, y, kpiCardWidth, kpiCardHeight, 3, 3, "F");

        // Value
        doc.setFont(FONT, "bold");
        fitFontSize(card.value, kpiCardWidth - 4, 11);
        doc.setTextColor(...card.color);
        doc.text(card.value, x + kpiCardWidth / 2, y + 12, { align: "center" });

        // Label
        doc.setFont(FONT, "normal");
        fitFontSize(card.label, kpiCardWidth - 4, 7);
        doc.setTextColor(...COLORS.darkGray);
        doc.text(card.label, x + kpiCardWidth / 2, y + 20, { align: "center" });
    });

    y += kpiCardHeight + 6;

    // What "revenue" means, under the numbers that use it.
    doc.setFont(FONT, "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.textMuted);
    doc.text(t("orders.export.file.revenueNote"), start, y, { align: startAlign });
    y += 10;

    // Status Breakdown Table
    drawHeading(t("orders.export.file.byStatus"), y);
    y += 4;

    const statusRows: CellInput[][] = reportStatusCounts(orders, locale).map((line) => [
        statusCell(line.label, line.status),
        formatCount(line.count),
        percent(line.count, stats.total),
    ]);

    y = drawTable(y, [
        { header: t("orders.export.file.status") },
        { header: t("orders.export.file.orders"), numeric: true },
        { header: t("orders.export.file.share"), numeric: true },
    ], statusRows, { fontSize: 9, headFontSize: 8, cellPadding: 3.5, pageTitle: summaryTitle }) + 12;

    // Payment Breakdown: on this page when it fits, else on its own.
    if (y > pageHeight - footerRoom - 40) {
        doc.addPage();
        y = drawPageHeader(t("orders.export.file.continued", { title: summaryTitle }));
    }
    drawHeading(t("orders.export.file.byPayment"), y);
    y += 4;

    const paymentRows: CellInput[][] = Object.entries(stats.byPayment)
        .sort((a, b) => b[1].count - a[1].count)
        .map(([status, data]) => [
            reportPaymentLabel(status, t),
            formatCount(data.count),
            pdfMoney(data.revenue, locale),
        ]);

    drawTable(y, [
        { header: t("orders.export.file.payment") },
        { header: t("orders.export.file.orders"), numeric: true },
        { header: t("orders.export.file.revenue"), numeric: true },
    ], paymentRows, { fontSize: 9, headFontSize: 8, cellPadding: 3.5, pageTitle: summaryTitle });

    // ============================================
    // ORDER LIST (for the order_list report type)
    // ============================================
    if (reportType === "order_list") {
        doc.addPage();
        const listTitle = t("orders.export.orderList");
        const tableY = drawPageHeader(listTitle);

        const listFontSize = 7.5;
        const listPadding = { top: 2, bottom: 2, left: 1.5, right: 1.5 };
        const orderIdWidth = 24.5;
        // The order number column's text width, measured as the table measures it.
        const orderIdSpace = orderIdWidth - listPadding.left - listPadding.right;
        const listTextWidth = (text: string) => {
            doc.setFont(FONT, "normal");
            doc.setFontSize(listFontSize);
            return doc.getTextWidth(text);
        };

        const orderRows: CellInput[][] = orders.map((order) => {
            // What the customer pays, items after the discount plus delivery,
            // as the order card shows it, with the delivery named under it.
            const fee = Math.round(Number(order.delivery_fee) || 0);
            const total = pdfMoney(orderListTotal(order), locale);
            return [
                breakAfterHyphens(order.order_id || order.id.slice(0, 8), orderIdSpace, listTextWidth),
                // The number to call under the name it belongs to.
                [order.customer_name, order.phone].filter(Boolean).join("\n") || "—",
                reportPlaceLabel(orderPlace(order), language),
                reportItemsText(order, locale, NO_BREAK_SPACE) || "—",
                !order.is_return && fee > 0
                    ? `${total}\n${t("orders.card.deliveryIncluded", { amount: formatCount(fee) })}`
                    : total,
                statusCell(reportStatusLabel(order, locale), order.status),
                reportOrderDay(order.created_at, locale),
            ];
        });

        // Long text wraps, nothing is cut. At 7.5pt an order number up to
        // «RTN-1261129001», a name like «زينب علي (أم حسين)», a phone,
        // «Sulaymaniyah», every Arabic status, «30 تشرين الثاني» and «شامل
        // التوصيل 10,000» each fit their column on one line; a longer order
        // number breaks after a hyphen. The products get the rest of the width.
        drawTable(tableY, [
            { header: t("orders.export.file.orderId"), width: orderIdWidth },
            { header: t("orders.export.file.customer"), width: 27 },
            { header: t("orders.export.file.governorate"), width: 21 },
            { header: t("orders.export.file.items") },
            { header: t("orders.export.file.total"), width: 28, numeric: true },
            { header: t("orders.export.file.status"), width: 22 },
            { header: t("orders.export.file.date"), width: 21 },
        ], orderRows, {
            fontSize: listFontSize,
            headFontSize: 7,
            cellPadding: listPadding,
            pageTitle: listTitle,
        });
    }

    // ============================================
    // GOVERNORATES PAGE
    // ============================================
    if (stats.byCity.length > 0) {
        doc.addPage();
        const placesTitle = t("orders.export.file.governorates");
        const placesY = drawPageHeader(placesTitle);

        const placeRows: CellInput[][] = stats.byCity.slice(0, 30).map((place) => [
            reportPlaceLabel(place.city, language),
            formatCount(place.total),
            formatCount(place.delivered),
            formatCount(place.rejected),
            rateCell(place.delivered, place.rejected),
            pdfMoney(place.revenue, locale),
        ]);

        const placesEnd = drawTable(placesY, [
            { header: t("orders.export.file.governorate") },
            { header: t("orders.export.file.orders"), numeric: true },
            { header: t("orders.export.file.delivered"), numeric: true },
            { header: t("orders.export.file.rejected"), numeric: true },
            { header: t("orders.export.file.deliveryRate"), numeric: true },
            { header: t("orders.export.file.revenue"), numeric: true },
        ], placeRows, { fontSize: 8.5, headFontSize: 8, cellPadding: 3.5, pageTitle: placesTitle });

        // Summary line
        const finalY = placesEnd + 8;
        doc.setFont(FONT, "bold");
        doc.setFontSize(9);
        doc.setTextColor(...COLORS.text);
        doc.text(t("orders.export.file.governorateCount", { count: stats.byCity.length }), start, finalY, { align: startAlign });
        doc.text(t("orders.export.file.revenueLine", { amount: pdfMoney(stats.totalRevenue, locale) }), end, finalY, { align: endAlign });
    }

    // ============================================
    // FOOTERS: every page after the cover, once the page count is known
    // ============================================
    const pages = doc.getNumberOfPages();
    for (let page = 2; page <= pages; page++) {
        doc.setPage(page);
        const footerY = pageHeight - 8;
        doc.setDrawColor(...COLORS.mediumGray);
        doc.setLineWidth(0.3);
        doc.line(margin, footerY - 4, pageWidth - margin, footerY - 4);
        doc.setFont(FONT, "normal");
        doc.setFontSize(7);
        doc.setTextColor(...COLORS.darkGray);
        doc.text(t("orders.export.file.footer"), start, footerY, { align: startAlign });
        doc.text(t("orders.export.file.page", { page, pages }), end, footerY, { align: endAlign });
        doc.text(madeAt, pageWidth / 2, footerY, { align: "center" });
    }

    return doc;
}

export async function generatePDFReport(options: PDFReportOptions): Promise<void> {
    const doc = await buildPdfReport(options, await loadReportFonts());
    doc.save(reportFileName("pdf"));
}
