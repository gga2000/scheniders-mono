"use client";

import { bucketsBetween, periodBucket } from "@/lib/finance/buckets";
import { useMemo } from "react";
import type { Order, Product } from "@/lib/supabase";
import type { Granularity } from "./use-finance-period";
import { isRealizedRevenue, isSaleOrder, NON_SALE_STATUSES } from "@/lib/order-revenue";
import { lineRevenues } from "@/lib/finance/line-revenue";
import { resolveOrderLineCost, type CostSnapshots } from "@/lib/finance/item-cost";
import { isRefundRow, reportDate } from "@/lib/refunds/refund-reporting";
import { deliveryRatePct } from "@/lib/analytics/delivery-rate";
import { baghdadDayStart } from "@/lib/order-window";
import { buildStatement, dayProfit, type CostLineId, type FinanceSummary } from "@/lib/finance/summary";

export interface DateInterval {
    start: Date;
    end: Date;
}

interface BucketPoint {
    bucket: string; // yyyy-mm-dd or yyyy-Www or yyyy-mm
    ts: number;
    revenue: number;
    delivered_revenue: number;
    orders: number;
    delivered: number;
    product_cost: number;
    delivery_cost: number;
    discount: number;
    refunds: number;
    expenses: number;
    salaries: number;
    profit: number;
}

/** The Finances summary (get_finance_summary) of the picked period and of the one it is compared to. */
export interface OverviewSummaries {
    current: FinanceSummary | null;
    previous: FinanceSummary | null;
}

export type Dimension = "day" | "channel" | "city" | "product" | "paymentMethod";

export interface FinanceOverviewResult {
    // Scalar KPIs for current period
    gross_revenue: number;
    net_revenue: number; // excludes rejected + returns
    /** From here to margin_pct: the Finances statement (buildStatement), by delivery day. */
    delivered_revenue: number;
    refund_value: number;
    product_cost: number;
    /** Delivered units with no cost on file; COGS and profit exclude them. */
    missing_cost_units: number;
    /** What the courier kept less what the customers paid for delivery, plus courier bills. */
    delivery_cost: number;
    discount: number;
    /** Ads and other costs. Delivery and salaries have their own lines; stock purchases are not a cost of the period. */
    expenses: number;
    salaries: number;
    marketing_cost: number;
    gross_profit: number;
    net_profit: number;
    margin_pct: number;
    orders_count: number;
    delivered_count: number;
    aov: number;
    /** Delivered out of delivered + refused, in percent; null until one order reached either end. */
    delivery_rate: number | null;

    // Cash view
    cash_realized: number; // delivered & paid orders
    cash_float: number; // confirmed/in-transit (COD floating)

    // Time series
    series: BucketPoint[];
    compareSeries: BucketPoint[]; // same shape, previous/YoY period

    // Compare scalars
    prev_gross_revenue: number;
    prev_net_profit: number;
    prev_orders_count: number;
    prev_delivered_count: number;
    prev_aov: number;
    prev_cash_realized: number;

    // Breakdowns
    by_channel: Array<{ key: string; label: string; revenue: number; orders: number; profit: number }>;
    by_city: Array<{ key: string; label: string; revenue: number; orders: number; profit: number; delivered: number }>;
    by_product: Array<{ key: string; label: string; revenue: number; units: number; profit: number; margin: number }>;
    by_payment: Array<{ key: string; label: string; revenue: number; orders: number }>;

    // Top movers
    top_gainer_product: { name: string; delta: number; revenue: number } | null;
    top_loser_product: { name: string; delta: number; revenue: number } | null;
    top_gainer_channel: { name: string; delta: number; revenue: number } | null;
    top_loser_channel: { name: string; delta: number; revenue: number } | null;
}

function withinInterval(date: Date, i: DateInterval): boolean {
    return date >= i.start && date <= i.end;
}

const CHANNEL_LABELS: Record<string, string> = {
    whatsapp: "WhatsApp",
    lightfunnels: "Lightfunnels",
    meta: "Meta Ads",
    tiktok: "TikTok",
    delivery_import: "Delivery",
    shop: "Shop",
    other: "Direct / Other",
};

const PAYMENT_LABELS: Record<string, string> = {
    cod: "Cash on Delivery",
    prepaid: "Prepaid",
    paid: "Paid",
    partial: "Partial",
    pending: "Pending",
};

const NO_FIGURES = {
    delivered_revenue: 0, refund_value: 0, product_cost: 0, missing_cost_units: 0, delivery_cost: 0,
    expenses: 0, salaries: 0, marketing_cost: 0, gross_profit: 0, net_profit: 0, margin_pct: 0,
};

/**
 * The profit figures, from the same statement as the Finances page and never
 * added up here a second time: a sale counts on the day it was delivered, and
 * the courier's fees and the salaries paid are costs too.
 */
function profitFigures(summary: FinanceSummary | null): typeof NO_FIGURES {
    if (!summary) return NO_FIGURES;
    const statement = buildStatement(summary);
    const line = (id: CostLineId) => statement.lines.find((l) => l.id === id)?.amount ?? 0;
    return {
        delivered_revenue: statement.sales,
        refund_value: line("refunds"),
        product_cost: line("product_cost"),
        missing_cost_units: summary.sales.missing_cost_units,
        delivery_cost: line("delivery"),
        expenses: line("ads") + line("other"),
        salaries: line("salaries"),
        marketing_cost: line("ads"),
        gross_profit: statement.sales - line("product_cost"),
        net_profit: statement.netProfit,
        margin_pct: (statement.margin ?? 0) * 100,
    };
}

/**
 * The Advanced Overview. What was sold (orders placed, channels, cities, the
 * basket) is read from the orders by the day they were placed; every profit
 * figure comes from the Finances summaries, so both pages show one profit.
 */
export function useFinanceOverview(
    orders: Order[],
    products: Product[],
    summaries: OverviewSummaries,
    current: DateInterval,
    previous: DateInterval | null,
    granularity: Granularity,
    /** Unit costs frozen at delivery; absent lines use the cost on file now. */
    snapshots?: CostSnapshots,
): FinanceOverviewResult {
    return useMemo(() => {
        const toDate = (s: string) => new Date(s);

        // Sales by the day they were placed, refunds by the day they were paid.
        const inInterval = (o: Order, i: DateInterval) => {
            const d = reportDate(o);
            return d !== null && withinInterval(d, i);
        };
        const currOrders = orders.filter((o) => inInterval(o, current));
        const prevOrders = previous ? orders.filter((o) => inInterval(o, previous)) : [];

        const calc = (oList: Order[], summary: FinanceSummary | null, interval: DateInterval) => {
            let gross = 0;
            let discount_sum = 0;
            let cash_realized = 0;
            let cash_float = 0;
            let delivered_count = 0;
            const non_rejected: Order[] = [];

            for (const o of oList) {
                // A test order is never a sale: the orders bar already leaves it out.
                if (o.is_test) continue;
                const value = o.price || 0;
                const disc = o.discount_amount || 0;

                // Never became a sale: not revenue, and its discount was never given.
                if (NON_SALE_STATUSES.includes(o.status)) continue;
                discount_sum += disc;
                if (isRefundRow(o)) continue;

                non_rejected.push(o);
                gross += value;

                if (o.status === "delivered" || o.status === "completed") {
                    delivered_count++;
                    if (o.payment_status === "paid" || o.payment_status === "cod") {
                        cash_realized += value;
                    }
                }
                if (o.status === "confirmed" || o.status === "in_transit") {
                    cash_float += value;
                }
            }

            const orders_count = non_rejected.length;
            const aov = orders_count > 0 ? gross / orders_count : 0;
            // Same definition as Reports and the dashboard (lib/analytics/delivery-rate.ts).
            // Cancelled orders never left the shop, so they are not failed deliveries.
            const rejected_count = oList.filter((o) => o.status === "rejected" && !isRefundRow(o)).length;
            const delivery_rate = deliveryRatePct(delivered_count, rejected_count);

            // time series
            const map = new Map<string, BucketPoint>();
            const bucketAt = (at: Date): BucketPoint => {
                const { key, ts } = periodBucket(at, granularity);
                const known = map.get(key);
                if (known) return known;
                const empty: BucketPoint = {
                    bucket: key, ts, revenue: 0, delivered_revenue: 0, orders: 0, delivered: 0,
                    product_cost: 0, delivery_cost: 0, discount: 0, refunds: 0, expenses: 0, salaries: 0, profit: 0,
                };
                map.set(key, empty);
                return empty;
            };
            for (const o of oList) {
                // isSaleOrder leaves test orders out, as the totals above do.
                if (!isSaleOrder(o)) continue;
                const b = bucketAt(reportDate(o) ?? toDate(o.created_at));
                b.revenue += o.price || 0;
                b.orders++;
                b.discount += o.discount_amount || 0;
            }
            for (const day of summary?.daily ?? []) {
                const b = bucketAt(new Date(baghdadDayStart(day.day)));
                b.delivered_revenue += day.revenue;
                b.delivered += day.orders;
                b.product_cost += day.product_cost;
                b.delivery_cost += day.courier + day.courier_file;
                b.refunds += day.refunds;
                b.expenses += day.expenses;
                b.salaries += day.salaries;
                b.profit += dayProfit(day);
            }
            // Empty buckets across the interval, so the chart has no holes.
            for (const { ts } of bucketsBetween(interval.start, interval.end, granularity)) bucketAt(new Date(ts));
            const series = Array.from(map.values()).sort((a, b) => a.ts - b.ts);

            return {
                gross_revenue: gross,
                ...profitFigures(summary),
                discount: discount_sum,
                orders_count,
                delivered_count,
                aov,
                delivery_rate,
                cash_realized,
                cash_float,
                series,
            };
        };

        const curr = calc(currOrders, summaries.current, current);
        const prev = previous
            ? calc(prevOrders, summaries.previous, previous)
            : null;

        // Breakdowns on current period
        const byChannel = new Map<string, { revenue: number; orders: number; profit: number }>();
        const byCity = new Map<string, { revenue: number; orders: number; profit: number; delivered: number }>();
        const byProduct = new Map<string, { revenue: number; units: number; profit: number }>();
        const byPayment = new Map<string, { revenue: number; orders: number }>();
        const prevByChannel = new Map<string, number>();
        const prevByProduct = new Map<string, number>();

        for (const o of currOrders) {
            if (!isSaleOrder(o)) continue;
            const val = o.price || 0;
            // channel
            const ch = o.source || "other";
            const chEntry = byChannel.get(ch) || { revenue: 0, orders: 0, profit: 0 };
            chEntry.revenue += val;
            chEntry.orders++;
            byChannel.set(ch, chEntry);
            // city
            const ci = o.city || o.governorate_code || "Unknown";
            const ciEntry = byCity.get(ci) || { revenue: 0, orders: 0, profit: 0, delivered: 0 };
            ciEntry.revenue += val;
            ciEntry.orders++;
            if (isRealizedRevenue(o)) ciEntry.delivered++;
            byCity.set(ci, ciEntry);
            // payment
            const pay = o.payment_status || "pending";
            const payEntry = byPayment.get(pay) || { revenue: 0, orders: 0 };
            payEntry.revenue += val;
            payEntry.orders++;
            byPayment.set(pay, payEntry);
            // product: each line's part of what the customer paid, so an order discount comes off its products too
            const paid = lineRevenues(o);
            for (const [i, it] of (o.items || []).entries()) {
                const key = it.name || "Unknown";
                const cost = resolveOrderLineCost(o, i, it, products, snapshots).cost;
                const profit = paid[i] - cost;
                const prod = byProduct.get(key) || { revenue: 0, units: 0, profit: 0 };
                prod.revenue += paid[i];
                prod.units += it.quantity;
                if (isRealizedRevenue(o)) prod.profit += profit;
                byProduct.set(key, prod);
            }
        }

        for (const o of prevOrders) {
            if (!isSaleOrder(o)) continue;
            const ch = o.source || "other";
            prevByChannel.set(ch, (prevByChannel.get(ch) || 0) + (o.price || 0));
            const paid = lineRevenues(o);
            for (const [i, it] of (o.items || []).entries()) {
                const key = it.name || "Unknown";
                prevByProduct.set(key, (prevByProduct.get(key) || 0) + paid[i]);
            }
        }

        // Attribute channel profit pro-rata from curr.net_profit (approximation)
        const totalRev = Array.from(byChannel.values()).reduce((s, c) => s + c.revenue, 0) || 1;
        const channels = Array.from(byChannel.entries())
            .map(([k, v]) => ({
                key: k,
                label: CHANNEL_LABELS[k] || k,
                revenue: v.revenue,
                orders: v.orders,
                profit: (v.revenue / totalRev) * curr.net_profit,
            }))
            .sort((a, b) => b.revenue - a.revenue);

        const cities = Array.from(byCity.entries())
            .map(([k, v]) => ({
                key: k,
                label: k,
                revenue: v.revenue,
                orders: v.orders,
                delivered: v.delivered,
                profit: (v.revenue / totalRev) * curr.net_profit,
            }))
            .sort((a, b) => b.revenue - a.revenue);

        const productList = Array.from(byProduct.entries())
            .map(([k, v]) => ({
                key: k,
                label: k,
                revenue: v.revenue,
                units: v.units,
                profit: v.profit,
                margin: v.revenue > 0 ? (v.profit / v.revenue) * 100 : 0,
            }))
            .sort((a, b) => b.revenue - a.revenue);

        const payments = Array.from(byPayment.entries())
            .map(([k, v]) => ({ key: k, label: PAYMENT_LABELS[k] || k, revenue: v.revenue, orders: v.orders }))
            .sort((a, b) => b.revenue - a.revenue);

        // Movers
        let topGainerProduct: FinanceOverviewResult["top_gainer_product"] = null;
        let topLoserProduct: FinanceOverviewResult["top_loser_product"] = null;
        for (const p of productList) {
            const prevRev = prevByProduct.get(p.key) || 0;
            const delta = p.revenue - prevRev;
            if (!topGainerProduct || delta > topGainerProduct.delta) {
                topGainerProduct = { name: p.label, delta, revenue: p.revenue };
            }
            if (!topLoserProduct || delta < topLoserProduct.delta) {
                topLoserProduct = { name: p.label, delta, revenue: p.revenue };
            }
        }

        let topGainerChannel: FinanceOverviewResult["top_gainer_channel"] = null;
        let topLoserChannel: FinanceOverviewResult["top_loser_channel"] = null;
        for (const c of channels) {
            const prevRev = prevByChannel.get(c.key) || 0;
            const delta = c.revenue - prevRev;
            if (!topGainerChannel || delta > topGainerChannel.delta) {
                topGainerChannel = { name: c.label, delta, revenue: c.revenue };
            }
            if (!topLoserChannel || delta < topLoserChannel.delta) {
                topLoserChannel = { name: c.label, delta, revenue: c.revenue };
            }
        }

        return {
            gross_revenue: curr.gross_revenue,
            net_revenue: curr.gross_revenue - curr.refund_value,
            delivered_revenue: curr.delivered_revenue,
            refund_value: curr.refund_value,
            product_cost: curr.product_cost,
            missing_cost_units: curr.missing_cost_units,
            delivery_cost: curr.delivery_cost,
            discount: curr.discount,
            expenses: curr.expenses,
            salaries: curr.salaries,
            marketing_cost: curr.marketing_cost,
            gross_profit: curr.gross_profit,
            net_profit: curr.net_profit,
            margin_pct: curr.margin_pct,
            orders_count: curr.orders_count,
            delivered_count: curr.delivered_count,
            aov: curr.aov,
            delivery_rate: curr.delivery_rate,
            cash_realized: curr.cash_realized,
            cash_float: curr.cash_float,
            series: curr.series,
            compareSeries: prev?.series || [],
            prev_gross_revenue: prev?.gross_revenue || 0,
            prev_net_profit: prev?.net_profit || 0,
            prev_orders_count: prev?.orders_count || 0,
            prev_delivered_count: prev?.delivered_count || 0,
            prev_aov: prev?.aov || 0,
            prev_cash_realized: prev?.cash_realized || 0,
            by_channel: channels,
            by_city: cities,
            by_product: productList,
            by_payment: payments,
            top_gainer_product: topGainerProduct,
            top_loser_product: topLoserProduct,
            top_gainer_channel: topGainerChannel,
            top_loser_channel: topLoserChannel,
        };
    }, [orders, products, summaries, current, previous, granularity, snapshots]);
}
