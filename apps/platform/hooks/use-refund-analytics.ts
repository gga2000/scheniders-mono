"use client";

import { useMemo } from "react";
import type { Order } from "@/lib/supabase";
import { normalizeGovernorate, governorateLabel } from "@/lib/governorate-normalize";
import { OPEN_RETURN_STATUSES, refundPaidAt } from "@/lib/refunds/refund-reporting";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";

export interface RefundReasonRow {
    reason: string;
    count: number;
    value: number;
}

export interface RefundOrderRow {
    id: string;
    order_id: string;
    customer_name: string;
    phone: string;
    city?: string;
    price: number;
    status: string;
    is_return: boolean;
    items: number;
    lines: Array<{ name: string; value: number }>;
    /** Where it came back from, as the shop reads it. */
    governorate: string;
    reason?: string;
    refunded_at: string;
    /** False for a return still open that was written before the period: it is owed now, but it did not come back in it. */
    in_period: boolean;
    days_since: number;
}

export interface RefundProductRow {
    name: string;
    units: number;
    value: number;
    orders: number;
}

export interface RefundDailyPoint {
    date: string;
    value: number;
    count: number;
}

export interface RefundAnalyticsResult {
    totalValue: number;
    totalCount: number;
    avgRefundValue: number;
    refundRate: number;
    refundRatePrev: number;
    valueDelta: number;
    valuePrev: number;
    pendingReturns: number;
    pendingReturnsValue: number;
    failedReturns: number;
    daily: RefundDailyPoint[];
    reasons: RefundReasonRow[];
    products: RefundProductRow[];
    orders: RefundOrderRow[];
    byCity: Array<{ city: string; count: number; value: number }>;
}

function ageInDays(date: string, now: number): number {
    const t = new Date(date).getTime();
    if (Number.isNaN(t)) return 0;
    return Math.max(0, Math.floor((now - t) / (24 * 3600 * 1000)));
}

/** Reason key for refunds with no reason text; the UI words it in the active language. */
export const UNSPECIFIED_REASON = "";

function normalizeReason(raw: string): string {
    const trimmed = (raw || "").trim();
    if (!trimmed) return UNSPECIFIED_REASON;
    // Take first line, then first sentence-ish chunk, capped at 60 chars.
    const firstLine = trimmed.split(/\r?\n/)[0].trim();
    const firstChunk = firstLine.split(/[.،,;:|]/)[0].trim() || firstLine;
    if (firstChunk.length <= 60) return firstChunk;
    return firstChunk.slice(0, 57).trim() + "…";
}

/**
 * A row that sends money back, by the Finances page's rule: a return, never a
 * test one. A sale that carries a refund status by mistake moved no money.
 */
function isRefund(o: Order): boolean {
    return Boolean(o.is_return) && !o.is_test;
}

/** A return still open: written, waiting to go out, or already with the courier. Not paid yet. */
function isOpenReturn(o: Order): boolean {
    return isRefund(o) && OPEN_RETURN_STATUSES.includes(o.status);
}

/**
 * When the refunds tab files an order: a paid refund on the day the customer
 * was paid, any other return on the day it was written (writing its reason
 * later must not move it to that day), and a sale on its last change.
 */
function filedAt(o: Order): Date {
    return refundPaidAt(o) ?? new Date((!isRefund(o) && o.updated_at) || o.created_at);
}

export function useRefundAnalytics(
    orders: Order[],
    period: { start: Date; end: Date },
    previous: { start: Date; end: Date } | null,
): RefundAnalyticsResult {
    return useMemo(() => {
        const now = Date.now();
        const startMs = period.start.getTime();
        const endMs = period.end.getTime();

        let totalValue = 0;
        let totalCount = 0;
        let pendingReturns = 0;
        let pendingReturnsValue = 0;
        let failedReturns = 0;
        let totalShipped = 0;

        const dailyMap = new Map<string, { value: number; count: number }>();
        const reasonMap = new Map<string, { count: number; value: number }>();
        const productMap = new Map<string, { units: number; value: number; orders: number }>();
        const cityMap = new Map<string, { count: number; value: number }>();
        const refundOrders: RefundOrderRow[] = [];

        for (const o of orders) {
            const filed = filedAt(o);
            const refTime = filed.getTime();
            const inPeriod = refTime >= startMs && refTime <= endMs;
            // An open return is owed now, whatever month it began in.
            if (isOpenReturn(o)) {
                pendingReturns++;
                pendingReturnsValue += Math.abs(o.price || 0);
            } else if (!inPeriod) continue;

            // Track total shipped (denominator for rate) — orders that left warehouse
            if (!inPeriod || o.is_test) {
                // Not one of the period's parcels.
            } else if (
                o.status === "delivered" ||
                o.status === "completed" ||
                o.status === "in_transit" ||
                o.status === "rejected" ||
                isRefund(o)
            ) {
                totalShipped++;
            }

            if (!isRefund(o)) continue;

            // Refund orders may store price as negative (cash leaving the business).
            // Treat refund magnitude as positive throughout analytics so charts,
            // sums and "has data" checks work correctly.
            const value = Math.abs(o.price || 0);
            // Refunded money counts once it reached the customer; open and
            // failed refunds are counted on their own below.
            const paid = o.status === "refund_delivered";
            if (paid) {
                totalValue += value;
                totalCount++;
            }

            if (o.status === "refund_failed") {
                failedReturns++;
            }

            // Daily aggregation, on the day the customer was paid
            const paidAt = refundPaidAt(o);
            if (paidAt) {
                const dateKey = baghdadDayKey(paidAt);
                const day = dailyMap.get(dateKey) || { value: 0, count: 0 };
                day.value += value;
                day.count += 1;
                dailyMap.set(dateKey, day);
            }

            const govKey = normalizeGovernorate(o.governorate_code || o.city);

            // Open and failed refunds have moved no money: they stay out of the
            // breakdowns below so every share adds up to the paid total.
            if (paid) {
                // Reason aggregation — prefer short categorical reasons; fall back to a
                // truncated first line of notes so the UI doesn't render a paragraph.
                const reason = normalizeReason(o.rejection_reason || o.notes || "");
                const r = reasonMap.get(reason) || { count: 0, value: 0 };
                r.count += 1;
                r.value += value;
                reasonMap.set(reason, r);

                // City aggregation — normalize so Arabic / 3-letter / canonical codes
                // collapse into one row per governorate.
                const c = cityMap.get(govKey) || { count: 0, value: 0 };
                c.count += 1;
                c.value += value;
                cityMap.set(govKey, c);

                // Product breakdown
                for (const it of o.items || []) {
                    const name = it.name || "Unknown";
                    const p = productMap.get(name) || { units: 0, value: 0, orders: 0 };
                    p.units += it.quantity;
                    p.value += Math.abs((it.price || 0) * it.quantity);
                    p.orders += 1;
                    productMap.set(name, p);
                }
            }

            // Order row
            refundOrders.push({
                id: o.id,
                order_id: o.order_id,
                customer_name: o.customer_name,
                phone: o.phone,
                city: o.city,
                price: value,
                status: o.status,
                is_return: !!o.is_return,
                items: (o.items || []).reduce((s, it) => s + it.quantity, 0),
                lines: (o.items || []).map((it) => ({ name: it.name || "Unknown", value: Math.abs((it.price || 0) * it.quantity) })),
                governorate: governorateLabel(govKey),
                reason: o.rejection_reason,
                refunded_at: filed.toISOString(),
                in_period: inPeriod,
                days_since: ageInDays(filed.toISOString(), now),
            });
        }

        // Previous-period totals
        let valuePrev = 0;
        let countPrev = 0;
        let totalShippedPrev = 0;
        if (previous) {
            const ps = previous.start.getTime();
            const pe = previous.end.getTime();
            for (const o of orders) {
                const t = filedAt(o).getTime();
                if (t < ps || t > pe || o.is_test) continue;
                if (
                    o.status === "delivered" ||
                    o.status === "completed" ||
                    o.status === "in_transit" ||
                    o.status === "rejected" ||
                    isRefund(o)
                ) {
                    totalShippedPrev++;
                }
                if (!isRefund(o) || o.status !== "refund_delivered") continue;
                valuePrev += Math.abs(o.price || 0);
                countPrev++;
            }
        }

        // Daily series on Baghdad days, one point per day of the period.
        const daily: RefundDailyPoint[] = [];
        const lastKey = baghdadDayKey(period.end);
        for (let key = baghdadDayKey(period.start); key <= lastKey; key = addDaysToDayKey(key, 1)) {
            const entry = dailyMap.get(key) || { value: 0, count: 0 };
            daily.push({ date: key, value: entry.value, count: entry.count });
        }

        const reasons: RefundReasonRow[] = Array.from(reasonMap.entries())
            .map(([reason, v]) => ({ reason, count: v.count, value: v.value }))
            .sort((a, b) => b.value - a.value);

        const products: RefundProductRow[] = Array.from(productMap.entries())
            .map(([name, v]) => ({ name, units: v.units, value: v.value, orders: v.orders }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 10);

        const byCity = Array.from(cityMap.entries())
            .map(([code, v]) => ({ city: governorateLabel(code), count: v.count, value: v.value }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 8);

        refundOrders.sort((a, b) => b.refunded_at.localeCompare(a.refunded_at));

        const refundRate = totalShipped > 0 ? (totalCount / totalShipped) * 100 : 0;
        const refundRatePrev = totalShippedPrev > 0 ? (countPrev / totalShippedPrev) * 100 : 0;

        return {
            totalValue,
            totalCount,
            avgRefundValue: totalCount > 0 ? totalValue / totalCount : 0,
            refundRate,
            refundRatePrev,
            valueDelta: totalValue - valuePrev,
            valuePrev,
            pendingReturns,
            pendingReturnsValue,
            failedReturns,
            daily,
            reasons,
            products,
            orders: refundOrders,
            byCity,
        };
    }, [orders, period.start, period.end, previous]);
}
