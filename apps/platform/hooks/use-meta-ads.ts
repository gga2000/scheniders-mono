"use client";

import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { addDaysToDayKey, baghdadDayKey, baghdadDayStart, firstNonNullWithin } from "@/lib/order-window";
import {
    attributionCoverage,
    campaignMatcher,
    matchOrdersToCampaigns,
    buildDailySeries,
    previousRange,
    rangeForPreset,
    type AdRangePreset,
    type AdsOrderRow,
    type AttributionCoverage,
    type DailyAdsPoint,
    type DayRange,
} from "@/lib/ads-report";
import { groupAdsByAdset, type AdInsightDay } from "@/lib/ads-creatives";
import type { CampaignProducts } from "@/lib/ads-products";
import { adIdOf, linkHealth, type KnownMetaIds, type LinkHealth } from "@/lib/ads-insights";
import { authedFetch } from "@/lib/authed-fetch";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";

const tokenHealthSchema = z
    .object({ isValid: z.boolean(), expiresAt: z.string().nullable(), hasAdsRead: z.boolean() })
    .nullable();

const connectionSchema = z.object({
    success: z.literal(true),
    tokenHealth: tokenHealthSchema,
    connection: z
        .object({
            ad_account_id: z.string(),
            /** "partner": the shop shared the account with Fermi; "token": it pasted its own token. */
            link_kind: z.enum(["token", "partner"]).default("token"),
            usd_to_iqd: z.number(),
            is_active: z.boolean(),
            last_synced_at: z.string().nullable(),
            last_error: z.string().nullable(),
        })
        .nullable(),
    /** Fermi's Meta business id while «share with Fermi» is switched on. */
    partner: z.object({ businessId: z.string() }).nullable().default(null),
});

export type MetaAdsConnection = NonNullable<z.infer<typeof connectionSchema>["connection"]> & {
    /** Meta's verdict on the stored token; null when Meta could not be asked, and for a shared account. */
    tokenHealth: z.infer<typeof tokenHealthSchema>;
};

export type MetaAdsLinkKind = MetaAdsConnection["link_kind"];

interface MetaAdsStatus {
    connection: MetaAdsConnection | null;
    sharing: { businessId: string } | null;
}

export interface CampaignTotals {
    campaignId: string;
    campaignName: string;
    spendUsd: number;
    spendIqd: number;
    impressions: number;
    clicks: number;
    results: number;
    /** Orders matched to this campaign (see matchOrdersToCampaigns). */
    orders: number;
    delivered: number;
}

export interface MetaAdsReport {
    spendUsd: number;
    spendIqd: number;
    impressions: number;
    clicks: number;
    results: number;
    /** New customer orders placed in the range (no returns, replacements or tests). */
    orders: number;
    deliveredOrders: number;
    campaigns: CampaignTotals[];
    daily: DailyAdsPoint[];
    coverage: AttributionCoverage;
    /** Ad orders that could not be matched to any campaign. */
    unmatched: { orders: number; delivered: number };
    /** Ad and ad set id -> campaign id, so links that carry only those still match. */
    linkedIds: Record<string, string>;
    /** Ads, ad sets and campaigns Meta reported for the range. */
    known: KnownMetaIds;
    /** How many ad orders carry a link that names one ad. */
    links: LinkHealth;
    /** Orders and deliveries credited to one ad, for orders whose link named it. */
    byAd: Record<string, { orders: number; delivered: number }>;
    /** Orders placed through each campaign, by the first product in them: what Fermi guesses an ad's product from. */
    productsByCampaign: CampaignProducts;
}

/**
 * Real customer orders only, as the orders bar counts them: a return, a
 * replacement or a test order was never bought through an ad. The reads below
 * also leave out a trashed order, an unfinished checkout and stock taken in
 * person, which are not orders.
 */
function realOrders<T extends { or: (filters: string) => T }>(query: T): T {
    return query.or("is_return.is.null,is_return.eq.false").or("is_replacement.is.null,is_replacement.eq.false").or("is_test.is.null,is_test.eq.false");
}

/** The instants a run of Baghdad days starts and ends at (end exclusive). */
function rangeInstants(range: DayRange): { start: string; end: string } {
    return {
        start: new Date(baghdadDayStart(range.since)).toISOString(),
        end: new Date(baghdadDayStart(addDaysToDayKey(range.until, 1))).toISOString(),
    };
}

type PlacedRow = AdsOrderRow & { first_product: string | null };

async function fetchOrdersPlaced(tenantId: string, range: DayRange): Promise<PlacedRow[]> {
    const { start, end } = rangeInstants(range);
    return fetchAllPages<PlacedRow>((from, to) =>
        realOrders(
            supabase
                .from("orders")
                .select("created_at, status, ad_channel, attribution, first_product:items->0->>product_id")
                .eq("tenant_id", tenantId)
                .is("deleted_at", null)
                .is("take_kind", null)
                .neq("status", "pending_checkout")
                .gte("created_at", start)
                .lt("created_at", end),
        )
            .order("id")
            .range(from, to),
    );
}

interface DeliveredRow {
    delivered_at: string | null;
    completed_at: string | null;
    ad_channel: string | null;
    attribution: unknown;
}

/** Delivered orders on the day Finances counts them: the delivery, else the completion. */
async function fetchDelivered(tenantId: string, range: DayRange): Promise<DeliveredRow[]> {
    const { start, end } = rangeInstants(range);
    return fetchAllPages<DeliveredRow>((from, to) =>
        realOrders(
            supabase
                .from("orders")
                .select("delivered_at, completed_at, ad_channel, attribution")
                .eq("tenant_id", tenantId)
                .is("deleted_at", null)
                .is("take_kind", null)
                .in("status", ["delivered", "completed"])
                .or(firstNonNullWithin(["delivered_at", "completed_at"], start, end)),
        )
            .order("id")
            .range(from, to),
    );
}

async function fetchSpendDays(tenantId: string, range: DayRange) {
    return fetchAllPages((from, to) =>
        supabase
            .from("ad_spend_daily")
            .select("spend_date, campaign_id, campaign_name, spend_usd, spend_iqd, impressions, clicks, results")
            .eq("tenant_id", tenantId)
            .gte("spend_date", range.since)
            .lte("spend_date", range.until)
            .order("spend_date")
            .order("campaign_id")
            .range(from, to),
    );
}

async function fetchAdIds(tenantId: string, range: DayRange) {
    return fetchAllPages((from, to) =>
        supabase
            .from("ad_insights_daily")
            .select("ad_id, adset_id, campaign_id")
            .eq("tenant_id", tenantId)
            .gte("spend_date", range.since)
            .lte("spend_date", range.until)
            .order("spend_date")
            .order("ad_id")
            .range(from, to),
    );
}

function countByDay(stamps: readonly string[]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const s of stamps) {
        const day = baghdadDayKey(new Date(s));
        counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    return counts;
}

function countProducts(orders: readonly PlacedRow[], campaignOf: (order: PlacedRow) => string | null): CampaignProducts {
    const counts: Record<string, Record<string, number>> = {};
    for (const o of orders) {
        const campaign = o.first_product ? campaignOf(o) : null;
        if (campaign === null || !o.first_product) continue;
        const products = (counts[campaign] ??= {});
        products[o.first_product] = (products[o.first_product] ?? 0) + 1;
    }
    return counts;
}

/**
 * Every read names the shop: RLS lets a member of two shops read both, and
 * the report must show only the one they have open (audit R2 N4).
 */
async function fetchReport(tenantId: string, range: DayRange): Promise<MetaAdsReport> {
    const [spend, ads, placed, delivered] = await Promise.all([
        fetchSpendDays(tenantId, range),
        fetchAdIds(tenantId, range),
        fetchOrdersPlaced(tenantId, range),
        fetchDelivered(tenantId, range),
    ]);
    const linkedIds: Record<string, string> = {};
    const known = { ads: new Set<string>(), adsets: new Set<string>(), campaigns: new Set<string>() };
    for (const a of ads) {
        linkedIds[a.ad_id] = a.campaign_id;
        known.ads.add(a.ad_id);
        known.campaigns.add(a.campaign_id);
        if (a.adset_id) {
            linkedIds[a.adset_id] = a.campaign_id;
            known.adsets.add(a.adset_id);
        }
    }
    for (const r of spend) known.campaigns.add(r.campaign_id);

    const byAd: Record<string, { orders: number; delivered: number }> = {};
    const credit = (attribution: unknown, field: "orders" | "delivered") => {
        const adId = adIdOf(attribution, known);
        if (adId === null) return;
        const row = (byAd[adId] ??= { orders: 0, delivered: 0 });
        row[field]++;
    };
    for (const o of placed) if (o.ad_channel) credit(o.attribution, "orders");
    for (const o of delivered) if (o.ad_channel) credit(o.attribution, "delivered");

    const byCampaign = new Map<string, CampaignTotals>();
    const spendByDay = new Map<string, number>();
    const report: MetaAdsReport = {
        spendUsd: 0, spendIqd: 0, impressions: 0, clicks: 0, results: 0,
        orders: placed.length, deliveredOrders: delivered.length,
        campaigns: [], daily: [], coverage: attributionCoverage(placed), unmatched: { orders: 0, delivered: 0 }, linkedIds,
        known, links: linkHealth(placed, known), byAd, productsByCampaign: {},
    };

    for (const r of spend) {
        const usd = Number(r.spend_usd);
        report.spendUsd += usd;
        report.spendIqd += Number(r.spend_iqd);
        report.impressions += Number(r.impressions);
        report.clicks += Number(r.clicks);
        report.results += r.results;

        const c = byCampaign.get(r.campaign_id) ?? {
            campaignId: r.campaign_id, campaignName: r.campaign_name,
            spendUsd: 0, spendIqd: 0, impressions: 0, clicks: 0, results: 0, orders: 0, delivered: 0,
        };
        c.spendUsd += usd;
        c.spendIqd += Number(r.spend_iqd);
        c.impressions += Number(r.impressions);
        c.clicks += Number(r.clicks);
        c.results += r.results;
        byCampaign.set(r.campaign_id, c);

        spendByDay.set(r.spend_date, (spendByDay.get(r.spend_date) ?? 0) + Number(r.spend_iqd));
    }
    report.campaigns = [...byCampaign.values()].sort((a, b) => b.spendIqd - a.spendIqd);
    const placedMatch = matchOrdersToCampaigns(report.campaigns, placed, linkedIds);
    const deliveredMatch = matchOrdersToCampaigns(report.campaigns, delivered, linkedIds);
    for (const c of report.campaigns) {
        c.orders = placedMatch.byCampaign.get(c.campaignId) ?? 0;
        c.delivered = deliveredMatch.byCampaign.get(c.campaignId) ?? 0;
    }
    report.unmatched = { orders: placedMatch.unmatched, delivered: deliveredMatch.unmatched };
    report.productsByCampaign = countProducts(placed, campaignMatcher(report.campaigns, linkedIds));
    report.daily = buildDailySeries(
        range,
        spendByDay,
        countByDay(placed.map((o) => o.created_at)),
        countByDay(delivered.flatMap((o) => o.delivered_at ?? o.completed_at ?? [])),
    );
    return report;
}

function useReportFor(range: DayRange, enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["meta-ads", "report", tenantId, range.since, range.until],
        queryFn: () => {
            if (!tenantId) throw new Error("Meta Ads report requested without a shop");
            return fetchReport(tenantId, range);
        },
        staleTime: 60_000,
        enabled: enabled && !!tenantId,
    });
}

/** The selected range, plus the same-length window before it when `compare` is on. */
export function useMetaAdsReport(preset: AdRangePreset, compare: boolean) {
    const range = useMemo(() => rangeForPreset(preset), [preset]);
    return useMetaAdsRangeReport(range, compare);
}

/** A report for any Baghdad day range, plus the same-length window before it when `compare` is on. */
export function useMetaAdsRangeReport(range: DayRange, compare: boolean) {
    const previous = useMemo(() => previousRange(range), [range]);
    return { current: useReportFor(range, true), previous: useReportFor(previous, compare), range, previousRange: previous };
}

/**
 * The last Baghdad day with any ad spend, whatever range is on screen, so the
 * page can say the ads stopped. Null before any spend was synced.
 */
export function useMetaAdsLastSpendDay(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["meta-ads", "last-spend-day", tenantId],
        enabled: enabled && !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<string | null> => {
            if (!tenantId) throw new Error("last spend day requested without a shop");
            const { data, error } = await supabase
                .from("ad_spend_daily")
                .select("spend_date")
                .eq("tenant_id", tenantId)
                .gt("spend_iqd", 0)
                .order("spend_date", { ascending: false })
                .limit(1)
                .maybeSingle();
            if (error) throw new Error(error.message);
            return data?.spend_date ?? null;
        },
    });
}

/** One status read for the link and for «share with Fermi»; each hook below selects its part. */
function useMetaAdsStatus<T>(select: (status: MetaAdsStatus) => T) {
    const { session } = useAuth();
    const token = session?.access_token ?? "";
    const held = useSideReadsHeld();
    return useQuery({
        queryKey: ["meta-ads", "connection"],
        enabled: token !== "" && !held,
        queryFn: async (): Promise<MetaAdsStatus> => {
            const res = await authedFetch("/api/settings/meta-ads", { });
            if (!res.ok) throw new Error(`Meta Ads status failed: ${res.status}`);
            const parsed = connectionSchema.parse(await res.json());
            return {
                connection: parsed.connection ? { ...parsed.connection, tokenHealth: parsed.tokenHealth } : null,
                sharing: parsed.partner,
            };
        },
        select,
    });
}

const selectConnection = (s: MetaAdsStatus) => s.connection;
const selectSharing = (s: MetaAdsStatus) => s.sharing;

export function useMetaAdsConnection() {
    return useMetaAdsStatus(selectConnection);
}

/** Fermi's Meta business id while «share with Fermi» is on, else null (merchants paste a token). */
export function useMetaAdsSharing() {
    return useMetaAdsStatus(selectSharing);
}

/** Page-open auto refresh cadence; the server throttles anyway. */
const AUTO_REFRESH_MS = 5 * 60_000;

export function useMetaAdsSyncNow() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (opts?: { force?: boolean }) => {
            const res = await authedFetch(`/api/settings/meta-ads${opts?.force ? "?force=1" : ""}`, { method: "POST" });
            const body: unknown = await res.json();
            const parsed = z.object({ success: z.boolean(), error: z.string().optional() }).parse(body);
            if (!parsed.success) throw new Error(parsed.error ?? "Sync failed");
        },
        // The sync also posts the spend as expenses, so the profit beside it is read again too.
        onSettled: () =>
            Promise.all([
                qc.invalidateQueries({ queryKey: ["meta-ads"] }),
                qc.invalidateQueries({ queryKey: ["finance-summary"] }),
            ]),
    });
}

/** While mounted and connected, ask the server to sync every 5 minutes (throttled server-side). */
export function useMetaAdsAutoRefresh(enabled: boolean) {
    const { mutate } = useMetaAdsSyncNow();
    useEffect(() => {
        if (!enabled) return;
        mutate(undefined);
        const id = setInterval(() => mutate(undefined), AUTO_REFRESH_MS);
        return () => clearInterval(id);
    }, [enabled, mutate]);
}


async function fetchAdInsightDays(tenantId: string, range: DayRange): Promise<AdInsightDay[]> {
    const rows = await fetchAllPages((from, to) =>
        supabase
            .from("ad_insights_daily")
            .select("spend_date, ad_id, ad_name, adset_id, adset_name, campaign_id, spend_iqd, impressions, clicks, results, frequency")
            .eq("tenant_id", tenantId)
            .gte("spend_date", range.since)
            .lte("spend_date", range.until)
            .order("spend_date")
            .order("ad_id")
            .range(from, to),
    );
    return rows.map((r) => ({
        ...r,
        spend_iqd: Number(r.spend_iqd),
        impressions: Number(r.impressions),
        clicks: Number(r.clicks),
        frequency: Number(r.frequency),
    }));
}

/** Ad sets and ads for the range, grouped by campaign id. Fatigue needs 6+ days of history in the range. */
export function useMetaAdInsights(range: DayRange) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["meta-ads", "ad-insights", tenantId, range.since, range.until],
        enabled: !!tenantId,
        queryFn: async () => {
            if (!tenantId) throw new Error("ad insights requested without a shop");
            const sets = groupAdsByAdset(await fetchAdInsightDays(tenantId, range));
            const byCampaign = new Map<string, typeof sets>();
            for (const set of sets) {
                const list = byCampaign.get(set.campaignId);
                if (list) list.push(set);
                else byCampaign.set(set.campaignId, [set]);
            }
            return byCampaign;
        },
        staleTime: 60_000,
    });
}

const adAccountsSchema = z.discriminatedUnion("success", [
    z.object({
        success: z.literal(true),
        accounts: z.array(
            z.object({ id: z.string(), name: z.string(), currency: z.string(), status: z.number(), businessName: z.string().nullable() }),
        ),
    }),
    z.object({ success: z.literal(false), error: z.string() }),
]);

export type MetaAdAccount = Extract<z.infer<typeof adAccountsSchema>, { success: true }>["accounts"][number];

const outcomeSchema = z.object({ success: z.boolean(), error: z.string().optional() });

/** The ad accounts a pasted token (or, with none, the saved one) can read. Nothing is saved. */
export function useMetaAdAccounts() {
    return useMutation({
        mutationFn: async (accessToken: string | null): Promise<MetaAdAccount[]> => {
            const res = await authedFetch("/api/settings/meta-ads/accounts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(accessToken ? { accessToken } : {}),
            });
            const parsed = adAccountsSchema.parse(await res.json());
            if (!parsed.success) throw new Error(parsed.error);
            return parsed.accounts;
        },
    });
}

/** The accounts shared with Fermi that this shop may link (their ads go to its store). Nothing is saved. */
export function useMetaSharedAccounts() {
    return useMutation({
        mutationFn: async (): Promise<MetaAdAccount[]> => {
            const res = await authedFetch("/api/settings/meta-ads/partner", { method: "POST" });
            const parsed = adAccountsSchema.parse(await res.json());
            if (!parsed.success) throw new Error(parsed.error);
            return parsed.accounts;
        },
    });
}

/** The server's answer when a shared account is not this shop's to link. */
export const NOT_YOUR_SHARED_ACCOUNT = "not_your_shared_account";

/** Save the link and run the first import; a new account pulls 90 days. */
export function useMetaAdsConnect() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (input: { adAccountId: string; link: MetaAdsLinkKind; accessToken: string | null; usdToIqd: number }) => {
            const res = await authedFetch("/api/settings/meta-ads", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    adAccountId: input.adAccountId,
                    link: input.link,
                    usdToIqd: input.usdToIqd,
                    ...(input.link === "token" && input.accessToken ? { accessToken: input.accessToken } : {}),
                }),
            });
            const parsed = outcomeSchema.parse(await res.json());
            if (!parsed.success) throw new Error(parsed.error ?? "Connect failed");
        },
        onSettled: () => qc.invalidateQueries({ queryKey: ["meta-ads"] }),
    });
}

/** Change the dollar rate new syncs price spend at. */
export function useMetaAdsRate() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (usdToIqd: number) => {
            const res = await authedFetch("/api/settings/meta-ads", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ usdToIqd }),
            });
            const parsed = outcomeSchema.parse(await res.json());
            if (!parsed.success) throw new Error(parsed.error ?? "Saving the rate failed");
        },
        onSettled: () => qc.invalidateQueries({ queryKey: ["meta-ads", "connection"] }),
    });
}
