"use client";

// =====================================================================
// The offer builder's reads and writes: offers and product groups
// =====================================================================
// RLS keeps both tables to the caller's store: members read, products.edit
// writes. The database guards the rest (tg_offer_scope_guard: products and
// group of this shop; tg_offer_cost_guard: a price below cost needs a fresh
// confirmation, chosen products need a saved cost); offerSaveRefusal reads
// those errors. For a member who may not see costs the guard compares with
// the cost rounded up to a coarse step (cost_for_loss_check), so it can ask
// early and never tells the cost. The store reads live offers through its
// own 60 s cache.
// =====================================================================

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import {
    builderOfferSchema,
    productGroupSchema,
    rowFromDraft,
    type BuilderOfferRow,
    type OfferDraft,
    type ProductGroupRow,
} from "@/lib/offers/builder-model";

const OFFER_COLUMNS =
    "id, name, scope_kind, group_id, product_ids, min_subtotal_iqd, min_pieces, governorates, reward_kind, reward_value, is_active, combines, starts_at, ends_at, loss_confirmed_at, created_at, access, max_orders, once_per_phone, show_left";

const keys = {
    offers: (tenantId: string | null) => ["offer-builder", tenantId, "offers"] as const,
    groups: (tenantId: string | null) => ["offer-builder", tenantId, "groups"] as const,
};

/** The shop's builder offers, oldest first (the order the store reads). */
export function useBuilderOffers({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.offers(tenantId),
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<BuilderOfferRow[]> => {
            const { data, error } = await supabase
                .from("offers")
                .select(OFFER_COLUMNS)
                .eq("tenant_id", tenantId!)
                .order("created_at", { ascending: true });
            if (error) throw error;
            return z.array(builderOfferSchema).parse(data ?? []);
        },
    });
}

/** The shop's saved product groups, by name. */
export function useProductGroups({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.groups(tenantId),
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<ProductGroupRow[]> => {
            const { data, error } = await supabase
                .from("product_groups")
                .select("id, name, product_ids")
                .eq("tenant_id", tenantId!)
                .order("name", { ascending: true });
            if (error) throw error;
            return z.array(productGroupSchema).parse(data ?? []);
        },
    });
}

/** Orders each builder offer was on in the last 30 days, by offer id
 *  (order_offers, written by the store's checkout). An order counts once
 *  per offer, whatever it saved there. */
export function useBuilderOfferOrders({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["offer-builder", tenantId, "orders-30d"] as const,
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<ReadonlyMap<string, number>> => {
            const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
            const { data, error } = await supabase.from("order_offers").select("offer_id, order_id").eq("tenant_id", tenantId!).gte("created_at", since);
            if (error) throw error;
            const rows = z.array(z.object({ offer_id: z.string(), order_id: z.string() })).parse(data ?? []);
            const orders = new Map<string, Set<string>>();
            for (const r of rows) orders.set(r.offer_id, (orders.get(r.offer_id) ?? new Set<string>()).add(r.order_id));
            return new Map([...orders].map(([id, set]) => [id, set.size]));
        },
    });
}

/** Save a draft: insert when new, else update. `confirmLoss` stamps the
 *  below-cost confirmation the database asks for. Resolves to the id. */
export function useSaveBuilderOffer() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ draft, name, confirmLoss }: { draft: OfferDraft; name: string; confirmLoss: boolean }): Promise<string> => {
            if (!tenantId) throw new Error("no_tenant");
            const row = {
                ...rowFromDraft(draft, name),
                ...(confirmLoss ? { loss_confirmed_at: new Date().toISOString() } : {}),
            };
            if (draft.id) {
                const { error } = await supabase.from("offers").update(row).eq("id", draft.id).eq("tenant_id", tenantId);
                if (error) throw error;
                return draft.id;
            }
            const { data, error } = await supabase.from("offers").insert({ ...row, tenant_id: tenantId }).select("id").single();
            if (error) throw error;
            return data.id;
        },
        onSettled: () => qc.invalidateQueries({ queryKey: keys.offers(tenantId) }),
    });
}

/** Switch an offer on or off. */
export function useSetBuilderOfferActive() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, active, confirmLoss }: { id: string; active: boolean; confirmLoss: boolean }) => {
            const { error } = await supabase
                .from("offers")
                .update({ is_active: active, ...(confirmLoss ? { loss_confirmed_at: new Date().toISOString() } : {}) })
                .eq("id", id)
                .eq("tenant_id", tenantId!);
            if (error) throw error;
        },
        onSettled: () => qc.invalidateQueries({ queryKey: keys.offers(tenantId) }),
    });
}

export function useDeleteBuilderOffer() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) => {
            const { error } = await supabase.from("offers").delete().eq("id", id).eq("tenant_id", tenantId!);
            if (error) throw error;
        },
        onSettled: () => qc.invalidateQueries({ queryKey: keys.offers(tenantId) }),
    });
}

/** Save a product group (new when no id). Resolves to the id. */
export function useSaveProductGroup() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, name, productIds }: { id: string | null; name: string; productIds: string[] }): Promise<string> => {
            if (!tenantId) throw new Error("no_tenant");
            const row = { name: name.trim().slice(0, 80), product_ids: [...new Set(productIds)] };
            if (id) {
                const { error } = await supabase.from("product_groups").update(row).eq("id", id).eq("tenant_id", tenantId);
                if (error) throw error;
                return id;
            }
            const { data, error } = await supabase
                .from("product_groups")
                .insert({ ...row, tenant_id: tenantId })
                .select("id")
                .single();
            if (error) throw error;
            return data.id;
        },
        onSettled: () => qc.invalidateQueries({ queryKey: keys.groups(tenantId) }),
    });
}
