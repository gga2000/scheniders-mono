import { governorateLabel, resolveGovernorate } from "@scheniders/shared";
import type { Locale } from "@/lib/i18n";
import type { Order, PaymentStatus } from "@/types/order";
import { getOrderStatusLabel } from "@/lib/order-status-labels";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { BAGHDAD_UTC_OFFSET_HOURS, baghdadDayKey } from "@/lib/order-window";

/**
 * The words of the order files the orders page hands out (the PDF and Excel
 * report, the orders CSV), in the language the merchant reads the app in.
 *
 * The files were English whatever the app said: «Delivered», «COD», «TOTAL»
 * and «November 29, 2026» for a shop that works in Arabic, with the order
 * total missing its delivery (new-merchant test, 29 Nov 2026). Status names
 * come from lib/order-status-labels and payment and source names from the
 * keys the orders filters and Reports already use, so a file names things the
 * way the screen it came from does.
 */

/** The app's translator (useLanguage().t). */
export type ReportTranslate = (key: string, vars?: Record<string, string | number>) => string;

export interface ReportLanguage {
    t: ReportTranslate;
    locale: Locale;
}

/** A status as the order's row names it: a refund order's statuses read as a refund's. */
export function reportStatusLabel(order: Pick<Order, "status" | "is_return">, locale: Locale): string {
    return getOrderStatusLabel(order.status, locale, order.is_return);
}

export interface ReportStatusCount {
    status: Order["status"];
    label: string;
    count: number;
}

/**
 * Orders per status, named as their rows name them, most first. Counted by
 * name, so a refund the courier handed over is not added to the sales that
 * were delivered, and the two refund failures (`rejected`, `refund_failed`)
 * make one line.
 */
export function reportStatusCounts(orders: readonly Pick<Order, "status" | "is_return">[], locale: Locale): ReportStatusCount[] {
    const byLabel = new Map<string, ReportStatusCount>();
    for (const order of orders) {
        const label = reportStatusLabel(order, locale);
        const line = byLabel.get(label);
        if (line) line.count++;
        else byLabel.set(label, { status: order.status, label, count: 1 });
    }
    return [...byLabel.values()].sort((a, b) => b.count - a.count);
}

/** The payment filter's own names, so a file says what the filter says. */
const PAYMENT_KEYS: Record<PaymentStatus, string> = {
    cod: "orders.filter.paymentCoD",
    prepaid: "orders.filter.paymentPrepaid",
    pending: "orders.filter.paymentPending",
    partial: "orders.filter.paymentPartial",
    paid: "orders.card.paid",
};
const PAYMENT_KEY = new Map<string, string>(Object.entries(PAYMENT_KEYS));

/** An order without a payment state is pending, as the orders list reads it. */
export function reportPaymentLabel(paymentStatus: string | null | undefined, t: ReportTranslate): string {
    const status = paymentStatus || "pending";
    const key = PAYMENT_KEY.get(status);
    return key ? t(key) : status;
}

/** Where the order came from, as Reports names it; "" when it does not say. */
export function reportSourceLabel(source: string | null | undefined, t: ReportTranslate): string {
    if (!source) return "";
    const key = `reports.source.name.${source}`;
    const label = t(key);
    return label === key ? source : label;
}

/**
 * The governorate an order belongs to, as its Arabic name: «بغداد», "BGD"
 * and "Baghdad" are one place. A city that names no governorate gives way to
 * the order's governorate code; with neither, the city stays as typed, and
 * "" when the order names no place at all.
 */
export function orderPlace(order: Pick<Order, "city" | "governorate_code">): string {
    const city = order.city?.trim() ?? "";
    const code = order.governorate_code?.trim() ?? "";
    return resolveGovernorate(city)?.name ?? resolveGovernorate(code)?.name ?? (city || code);
}

/** A place from orderPlace in the reader's language. */
export function reportPlaceLabel(place: string, { t, locale }: ReportLanguage): string {
    return place ? governorateLabel(place, locale) : t("orders.export.file.noGovernorate");
}

/**
 * «حقيبة x2، محفظة x1»: one line per product, however many lines the order
 * split it into. `space` goes between a product and its count: the PDF passes
 * a no-break space so a wrapped cell never leaves «x1» alone on a line.
 */
export function reportItemsText(order: Pick<Order, "items">, locale: Locale, space = " "): string {
    return mergeOrderItems(order.items)
        .map((item) => `${item.name}${space}x${item.quantity}`)
        .join(locale === "ar" ? "، " : ", ");
}

/** Arabic names Iraq's months («تشرين الثاني») with Latin digits, as the app does. */
function dateLocale(locale: Locale): string {
    return locale === "ar" ? "ar-IQ-u-nu-latn" : "en-GB";
}

/**
 * The report's period, from two Baghdad day keys: «1–29 تشرين الثاني 2026»,
 * "1–29 Nov 2026", and one date when the period is one day. "" when a day key
 * is not a date.
 */
export function reportPeriodLabel(range: { from: string; to: string }, locale: Locale): string {
    const from = Date.parse(`${range.from}T00:00:00Z`);
    const to = Date.parse(`${range.to}T00:00:00Z`);
    if (Number.isNaN(from) || Number.isNaN(to)) return "";
    // A day key is a calendar day: read it at UTC midnight, in UTC.
    const format = new Intl.DateTimeFormat(dateLocale(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    return from === to ? format.format(from) : format.formatRange(Math.min(from, to), Math.max(from, to));
}

/** When a report was made, on Baghdad's clock: «29 تشرين الثاني 2026، 11:30 م», "29 Nov 2026, 11:30 pm". */
export function reportMadeAt(locale: Locale, now: number = Date.now()): string {
    return new Intl.DateTimeFormat(dateLocale(locale), {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hourCycle: "h12",
        timeZone: "Asia/Baghdad",
    }).format(now);
}

/** An order's day for a printed row: «29 تشرين الثاني» ("29 Nov"), with the year when it is not this year's. */
export function reportOrderDay(createdAt: string, locale: Locale, now: number = Date.now()): string {
    const at = Date.parse(createdAt);
    if (Number.isNaN(at)) return "";
    const sameYear = baghdadDayKey(at).slice(0, 4) === baghdadDayKey(now).slice(0, 4);
    return new Intl.DateTimeFormat(dateLocale(locale), {
        day: "numeric",
        month: "short",
        ...(sameYear ? {} : { year: "numeric" }),
        timeZone: "Asia/Baghdad",
    }).format(at);
}

/**
 * An instant as a spreadsheet date. A spreadsheet date has no time zone: the
 * cell holds the clock in Baghdad, so an order placed at 01:30 on the 30th is
 * not filed under the 29th, as it was when the file showed UTC.
 */
export function baghdadWallClock(createdAt: string): Date | null {
    const at = Date.parse(createdAt);
    return Number.isNaN(at) ? null : new Date(at + BAGHDAD_UTC_OFFSET_HOURS * 60 * 60 * 1000);
}

/** "Fermi_Report_2026-11-29.pdf": the Baghdad day the file was made, in a name every phone and courier system accepts. */
export function reportFileName(extension: string, now: number = Date.now()): string {
    return `Fermi_Report_${baghdadDayKey(now)}.${extension}`;
}
