import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { fetchAdInsights, fetchCampaignInsights, MetaAdsError } from "@/lib/meta-ads";
import { syncAdProducts } from "@/lib/meta-ads-products";
import { linkToken } from "@/lib/meta-ads-partner";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { META_EXPENSE_CATEGORY, META_EXPENSE_SOURCE, planMetaExpenses } from "@/lib/meta-ads-expenses";

/** Meta revises recent days (late conversions, refunds), so re-pull a rolling window. */
const SYNC_WINDOW_DAYS = 7;

/** A shop that has just connected gets this much history, so its page opens with numbers instead of a week. */
export const FIRST_SYNC_WINDOW_DAYS = 90;

export interface MetaAdsConnection {
    tenant_id: string;
    ad_account_id: string;
    /** "token": the shop's own token below; "partner": shared with Fermi, read with Fermi's token. */
    link_kind: string;
    access_token: string | null;
    usd_to_iqd: number;
}

export interface SyncOutcome {
    ok: boolean;
    rows: number;
    error?: string;
}

/** The ad account reports in Baghdad time, so its days must be named in Baghdad time too (a UTC day lags it by 3 hours every night). */
export function isoDay(d: Date): string {
    return d.toLocaleDateString("en-CA", { timeZone: "Asia/Baghdad" });
}

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/**
 * Keeps one auto "marketing" expense per day in step with synced ad spend (F1).
 * Manual marketing expenses are never touched; a day that has one is not auto-posted,
 * and an auto row for that day is removed so the spend is counted once.
 */
async function postAdSpendExpenses(db: ServiceDb, tenantId: string, since: string, until: string): Promise<void> {
    const [spend, manual, auto] = await Promise.all([
        // A first connect holds 90 days of every campaign: past 1,000 rows, a day left out would post too little.
        fetchAllPages(async (from, to) => {
            const page = await db
                .from("ad_spend_daily")
                .select("spend_date, spend_iqd")
                .eq("tenant_id", tenantId)
                .gte("spend_date", since)
                .lte("spend_date", until)
                .order("spend_date")
                .order("campaign_id")
                .range(from, to);
            if (page.error) throw new Error(page.error.message);
            return page;
        }),
        db.from("expenses").select("expense_date").eq("tenant_id", tenantId).eq("category", META_EXPENSE_CATEGORY).is("source", null).gte("expense_date", since).lte("expense_date", until),
        db.from("expenses").select("id, external_key, amount").eq("tenant_id", tenantId).eq("source", META_EXPENSE_SOURCE).gte("expense_date", since).lte("expense_date", until),
    ]);
    if (manual.error) throw new Error(manual.error.message);
    if (auto.error) throw new Error(auto.error.message);

    const planned = planMetaExpenses(
        tenantId,
        spend.map((r) => ({ spendDate: r.spend_date, spendIqd: Number(r.spend_iqd) })),
        new Set(manual.data.map((r) => r.expense_date)),
    );
    const existing = new Map(auto.data.map((r) => [r.external_key, r]));
    const plannedKeys = new Set(planned.map((r) => r.external_key));

    const stale = auto.data.filter((r) => r.external_key !== null && !plannedKeys.has(r.external_key)).map((r) => r.id);
    if (stale.length > 0) {
        const { error } = await db.from("expenses").delete().eq("tenant_id", tenantId).in("id", stale);
        if (error) throw new Error(error.message);
    }

    const toInsert = planned.filter((r) => !existing.has(r.external_key));
    if (toInsert.length > 0) {
        const { error } = await db.from("expenses").insert(toInsert);
        if (error) throw new Error(error.message);
    }
    for (const row of planned) {
        const found = existing.get(row.external_key);
        if (found && Number(found.amount) !== row.amount) {
            const { error } = await db.from("expenses").update({ amount: row.amount }).eq("tenant_id", tenantId).eq("id", found.id);
            if (error) throw new Error(error.message);
        }
    }
}

/**
 * Pull the rolling window for one tenant and upsert it. Service-role client
 * only. Every try, good or failed, stamps the row's updated_at: the cron
 * takes stores least recently tried first.
 */
export async function syncMetaAdsForTenant(
    db: ReturnType<typeof createSupabaseServiceClient>,
    conn: MetaAdsConnection,
    now: Date = new Date(),
    windowDays: number = SYNC_WINDOW_DAYS,
): Promise<SyncOutcome> {
    const until = isoDay(now);
    const since = isoDay(new Date(now.getTime() - windowDays * 86_400_000));

    try {
        const accessToken = linkToken(conn);
        if (!accessToken) throw new MetaAdsError("Sharing with Fermi is switched off, so this shared account cannot be read");
        const days = await fetchCampaignInsights({
            adAccountId: conn.ad_account_id,
            accessToken,
            since,
            until,
        });

        if (days.length > 0) {
            const { error } = await db.from("ad_spend_daily").upsert(
                days.map((d) => ({
                    tenant_id: conn.tenant_id,
                    spend_date: d.spendDate,
                    campaign_id: d.campaignId,
                    campaign_name: d.campaignName,
                    spend_usd: d.spendUsd,
                    usd_to_iqd: conn.usd_to_iqd,
                    spend_iqd: Math.round(d.spendUsd * conn.usd_to_iqd),
                    impressions: d.impressions,
                    clicks: d.clicks,
                    results: d.results,
                    synced_at: new Date().toISOString(),
                })),
                { onConflict: "tenant_id,spend_date,campaign_id" },
            );
            if (error) throw new Error(error.message);
        }

        const adDays = await fetchAdInsights({
            adAccountId: conn.ad_account_id,
            accessToken,
            since,
            until,
        });
        if (adDays.length > 0) {
            const { error } = await db.from("ad_insights_daily").upsert(
                adDays.map((d) => ({
                    tenant_id: conn.tenant_id,
                    spend_date: d.spendDate,
                    ad_id: d.adId,
                    ad_name: d.adName,
                    adset_id: d.adsetId,
                    adset_name: d.adsetName,
                    campaign_id: d.campaignId,
                    spend_usd: d.spendUsd,
                    spend_iqd: Math.round(d.spendUsd * conn.usd_to_iqd),
                    impressions: d.impressions,
                    clicks: d.clicks,
                    results: d.results,
                    frequency: d.frequency,
                    synced_at: new Date().toISOString(),
                })),
                { onConflict: "tenant_id,spend_date,ad_id" },
            );
            if (error) throw new Error(error.message);
        }

        await postAdSpendExpenses(db, conn.tenant_id, since, until);

        // The store's ads shelf is extra: when it fails, the money numbers
        // above are still in and the sync still counts as good.
        try {
            await syncAdProducts(db, { tenantId: conn.tenant_id, adAccountId: conn.ad_account_id, accessToken, now });
        } catch (e) {
            console.error(`[meta-ads-sync] ad products for ${conn.tenant_id}:`, e);
        }

        await db
            .from("meta_ads_connections")
            .update({ last_synced_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString() })
            .eq("tenant_id", conn.tenant_id);
        return { ok: true, rows: days.length };
    } catch (e) {
        const message = e instanceof MetaAdsError || e instanceof Error ? e.message : "Sync failed";
        await db
            .from("meta_ads_connections")
            .update({ last_error: message.slice(0, 500), updated_at: new Date().toISOString() })
            .eq("tenant_id", conn.tenant_id);
        return { ok: false, rows: 0, error: message };
    }
}
