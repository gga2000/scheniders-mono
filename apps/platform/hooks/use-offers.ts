"use client";

// =====================================================================
// Offers: the merchant's after-order offers, order-form add-ons, the two
// shop switches and the counts, for the Offers page
// =====================================================================
// RLS keeps every read and write to the caller's store: members read,
// `products.edit` writes (offers, add-ons, the switches). The price guard
// is the database's (tg_offer_value_guard): a price below cost needs a
// fresh confirmation (`loss_confirmed_at`), a product with no cost on file
// is refused; offerSaveRefusal reads both. Counts come from offer_stats,
// which shows profit only to members who may see cost.
// =====================================================================

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { Json } from "@scheniders/supabase";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import {
    EMPTY_STATS,
    bumpGroupWrites,
    bumpRowSchema,
    dealRowSchema,
    offerStatsSchema,
    type BumpRow,
    type DealRow,
    type OfferStats,
} from "@/lib/offers/offers-view";
import { EMPTY_INSIGHTS, SUGGESTION_SNOOZE_DAYS, offerInsightsSchema, type OfferInsights } from "@/lib/offers/offer-suggestions";
import { ladderSaveRows, tierRowSchema, type Rung, type TierRow } from "@/lib/offers/quantity-ladder";
import { productRepository } from "@/lib/repositories/product-repository";
import { fetchAllPages } from "@/lib/analytics/dashboard-order-facts";

/** How far back the page counts. */
export const OFFER_STATS_DAYS = 30;

const DEAL_COLUMNS =
    "id, name, offer_product_id, trigger_product_ids, trigger_category_ids, offer_price, window_minutes, is_active, look, copy, last_chance_product_id, last_chance_price, loss_confirmed_at, display_order, starts_at, ends_at";
const BUMP_COLUMNS =
    "id, product_id, bump_product_id, discount_percentage, fixed_price, is_active, headline, description, display_order, loss_confirmed_at, starts_at, ends_at";

const keys = {
    all: (tenantId: string | null) => ["offers", tenantId] as const,
    deals: (tenantId: string | null) => ["offers", tenantId, "deals"] as const,
    bumps: (tenantId: string | null) => ["offers", tenantId, "bumps"] as const,
    settings: (tenantId: string | null) => ["offers", tenantId, "settings"] as const,
    stats: (tenantId: string | null) => ["offers", tenantId, "stats", OFFER_STATS_DAYS] as const,
    insights: (tenantId: string | null) => ["offers", tenantId, "insights"] as const,
    dismissed: (tenantId: string | null) => ["offers", tenantId, "dismissed"] as const,
    tiers: (tenantId: string | null) => ["offers", tenantId, "tiers"] as const,
};

export interface OfferSettings {
    offers_paused: boolean;
    confirm_helper_enabled: boolean;
}

const settingsSchema = z.object({ offers_paused: z.boolean(), confirm_helper_enabled: z.boolean() });
const DEFAULT_SETTINGS: OfferSettings = { offers_paused: false, confirm_helper_enabled: false };

/** The store's after-order offers, in its order. */
export function useOfferDeals({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.deals(tenantId),
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<DealRow[]> => {
            const { data, error } = await supabase
                .from("post_purchase_offers")
                .select(DEAL_COLUMNS)
                .eq("tenant_id", tenantId)
                .order("display_order", { ascending: true })
                .order("created_at", { ascending: true });
            if (error) throw error;
            return z.array(dealRowSchema).parse(data ?? []);
        },
    });
}

/** The store's order-form add-ons (every product's). */
export function useOfferBumps({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.bumps(tenantId),
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<BumpRow[]> => {
            const { data, error } = await supabase
                .from("product_order_bumps")
                .select(BUMP_COLUMNS)
                .eq("tenant_id", tenantId)
                .order("display_order", { ascending: true });
            if (error) throw error;
            return z.array(bumpRowSchema).parse(data ?? []);
        },
    });
}

/** Pause-all and the confirm helper; both off until the merchant turns them on. */
export function useOfferSettings() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.settings(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<OfferSettings> => {
            const { data, error } = await supabase
                .from("offer_settings")
                .select("offers_paused, confirm_helper_enabled")
                .eq("tenant_id", tenantId)
                .maybeSingle();
            if (error) throw error;
            return data ? settingsSchema.parse(data) : DEFAULT_SETTINGS;
        },
    });
}

/** The last 30 days, per offer. */
export function useOfferStats() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.stats(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<OfferStats> => {
            const since = new Date(Date.now() - OFFER_STATS_DAYS * 86_400_000).toISOString();
            const { data, error } = await supabase.rpc("offer_stats", { _tenant_id: tenantId ?? "", _since: since });
            if (error) throw error;
            return data ? offerStatsSchema.parse(data) : EMPTY_STATS;
        },
    });
}

function useInvalidateOffers() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return () => queryClient.invalidateQueries({ queryKey: keys.all(tenantId) });
}

export function useSaveOfferSettings() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidateOffers();
    return useMutation({
        mutationFn: async (patch: Partial<OfferSettings>) => {
            if (!tenantId) throw new Error("no store");
            const { error } = await supabase
                .from("offer_settings")
                .upsert({ tenant_id: tenantId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "tenant_id" });
            if (error) throw error;
        },
        onSettled: invalidate,
    });
}

/** An after-order offer as the editor saves it. */
export interface DealInput {
    name: string | null;
    offer_product_id: string;
    trigger_product_ids: string[];
    trigger_category_ids: string[];
    offer_price: number;
    window_minutes: number;
    look: "card" | "story";
    copy: Json | null;
    last_chance_product_id: string | null;
    last_chance_price: number | null;
    starts_at: string | null;
    ends_at: string | null;
    is_active: boolean;
    /** The merchant confirmed a price below cost just now. */
    confirmLoss: boolean;
}

export function useSaveDeal() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidateOffers();
    return useMutation({
        mutationFn: async ({ id, input }: { id: string | null; input: DealInput }) => {
            if (!tenantId) throw new Error("no store");
            const { confirmLoss, ...fields } = input;
            const row = { ...fields, ...(confirmLoss ? { loss_confirmed_at: new Date().toISOString() } : {}) };
            const { error } = id
                ? await supabase.from("post_purchase_offers").update(row).eq("id", id).eq("tenant_id", tenantId)
                : await supabase.from("post_purchase_offers").insert({ ...row, tenant_id: tenantId });
            if (error) throw error;
        },
        onSettled: invalidate,
    });
}

/** An order-form add-on as the editor saves it: one add-on product at one
 *  price, offered with each of `trigger_product_ids`. */
export interface BumpGroupInput {
    trigger_product_ids: string[];
    bump_product_id: string;
    discount_percentage: number;
    fixed_price: number | null;
    headline: string | null;
    starts_at: string | null;
    ends_at: string | null;
    is_active: boolean;
    confirmLoss: boolean;
}

/** Saves an add-on group: one row per trigger product in one statement
 *  (a row for the same pair is updated in place, so its counts stay), then
 *  the group's rows that lost their trigger go. */
export function useSaveBumpGroup() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidateOffers();
    return useMutation({
        mutationFn: async ({ previous, allRows, input }: { previous: readonly BumpRow[]; allRows: readonly BumpRow[]; input: BumpGroupInput }) => {
            if (!tenantId) throw new Error("no store");
            const { upsertFor, removeIds } = bumpGroupWrites(allRows, previous, input.bump_product_id, input.trigger_product_ids);
            const confirmed = input.confirmLoss ? { loss_confirmed_at: new Date().toISOString() } : {};
            if (upsertFor.length > 0) {
                const { error } = await supabase.from("product_order_bumps").upsert(
                    upsertFor.map((productId) => ({
                        tenant_id: tenantId,
                        product_id: productId,
                        bump_product_id: input.bump_product_id,
                        discount_percentage: input.discount_percentage,
                        fixed_price: input.fixed_price,
                        headline: input.headline,
                        starts_at: input.starts_at,
                        ends_at: input.ends_at,
                        is_active: input.is_active,
                        ...confirmed,
                    })),
                    { onConflict: "product_id,bump_product_id" },
                );
                if (error) throw error;
            }
            if (removeIds.length > 0) {
                const { error } = await supabase.from("product_order_bumps").delete().in("id", removeIds).eq("tenant_id", tenantId);
                if (error) throw error;
            }
        },
        onSettled: invalidate,
    });
}

/** Turn one offer on or off. Turning a below-cost one on needs `confirmLoss`. */
export function useSetOfferActive() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidateOffers();
    return useMutation({
        mutationFn: async ({ source, ids, active, confirmLoss = false }: { source: "deal" | "bump"; ids: readonly string[]; active: boolean; confirmLoss?: boolean }) => {
            if (!tenantId) throw new Error("no store");
            const patch = { is_active: active, ...(confirmLoss ? { loss_confirmed_at: new Date().toISOString() } : {}) };
            const table = source === "deal" ? "post_purchase_offers" : "product_order_bumps";
            const { error } = await supabase.from(table).update(patch).in("id", [...ids]).eq("tenant_id", tenantId);
            if (error) throw error;
        },
        onSettled: invalidate,
    });
}

export function useDeleteOffer() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidateOffers();
    return useMutation({
        mutationFn: async ({ source, ids }: { source: "deal" | "bump"; ids: readonly string[] }) => {
            if (!tenantId) throw new Error("no store");
            const table = source === "deal" ? "post_purchase_offers" : "product_order_bumps";
            const { error } = await supabase.from(table).delete().in("id", [...ids]).eq("tenant_id", tenantId);
            if (error) throw error;
        },
        onSettled: invalidate,
    });
}

/** What the shop's own last 90 days say (offer_insights): pairs for
 *  «فيرمي لاحظ» and, per product, orders that took 2 or more pieces. */
export function useOfferInsights({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.insights(tenantId),
        enabled: enabled && !!tenantId,
        staleTime: 10 * 60_000,
        queryFn: async (): Promise<OfferInsights> => {
            const { data, error } = await supabase.rpc("offer_insights", { _tenant_id: tenantId ?? "" });
            if (error) throw error;
            return data ? offerInsightsSchema.parse(data) : EMPTY_INSIGHTS;
        },
    });
}

/** Ideas closed with «مو هسه» that are still snoozed. */
export function useDismissedSuggestions({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.dismissed(tenantId),
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<Set<string>> => {
            const at = new Date().toISOString();
            const rows = await fetchAllPages(async (from, to) => {
                const { data, error } = await supabase
                    .from("offer_suggestion_dismissals")
                    .select("suggestion_key")
                    .eq("tenant_id", tenantId ?? "")
                    .gt("until", at)
                    .order("suggestion_key", { ascending: true })
                    .range(from, to);
                if (error) throw error;
                return data ?? [];
            });
            return new Set(rows.map((r) => r.suggestion_key));
        },
    });
}

export function useDismissSuggestion() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidateOffers();
    return useMutation({
        mutationFn: async (key: string) => {
            if (!tenantId) throw new Error("no store");
            const until = new Date(Date.now() + SUGGESTION_SNOOZE_DAYS * 86_400_000).toISOString();
            const { error } = await supabase
                .from("offer_suggestion_dismissals")
                .upsert({ tenant_id: tenantId, suggestion_key: key, until }, { onConflict: "tenant_id,suggestion_key" });
            if (error) throw error;
        },
        onSettled: invalidate,
    });
}

/** Every price ladder in the shop (product_tiered_pricing). */
export function useOfferTiers({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.tiers(tenantId),
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<TierRow[]> => {
            // A shop can pass the 1,000-row page cap: read every page.
            return fetchAllPages(async (from, to) => {
                const { data, error } = await supabase
                    .from("product_tiered_pricing")
                    .select("product_id, min_quantity, max_quantity, price")
                    .eq("tenant_id", tenantId ?? "")
                    .order("product_id", { ascending: true })
                    .order("min_quantity", { ascending: true })
                    .range(from, to);
                if (error) throw error;
                return z.array(tierRowSchema).parse(data ?? []);
            });
        },
    });
}

const ladderCostSchema = z.enum(["ok", "below_cost", "cost_missing"]);
export type LadderCost = z.infer<typeof ladderCostSchema>;

/** The server's cost check for a ladder (ladder_cost_check): the cheapest
 *  price per piece against the highest cost of the product and its options.
 *  It also works for members who may not see cost, and never returns it. */
export function useLadderCostCheck() {
    return useMutation({
        mutationFn: async ({ productId, unitPrice }: { productId: string; unitPrice: number }): Promise<LadderCost> => {
            const { data, error } = await supabase.rpc("ladder_cost_check", { _product_id: productId, _unit_price: unitPrice });
            if (error) throw error;
            return ladderCostSchema.parse(data);
        },
    });
}

/** Saves one product's ladder in one transaction (save_product_children
 *  replaces only its price rows). The product's rows are read fresh first, so
 *  a one-piece row set in the product editor meanwhile is kept
 *  (ladderSaveRows). Empty rungs = no ladder. */
export function useSaveLadder() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidateOffers();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ productId, rungs }: { productId: string; rungs: readonly Rung[] }) => {
            if (!tenantId) throw new Error("no store");
            const { data, error } = await supabase
                .from("product_tiered_pricing")
                .select("product_id, min_quantity, max_quantity, price")
                .eq("tenant_id", tenantId)
                .eq("product_id", productId);
            if (error) throw error;
            const saved = z.array(tierRowSchema).parse(data ?? []);
            await productRepository.saveChildren(productId, { product_tiered_pricing: ladderSaveRows(saved, rungs) });
        },
        onSettled: async () => {
            await invalidate();
            await queryClient.invalidateQueries({ queryKey: ["products"] });
        },
    });
}
