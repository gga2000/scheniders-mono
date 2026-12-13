"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import type { PlanTier } from "@/lib/tenant";

export interface WalletData {
    balance_iqd: number;
    threshold_iqd: number;
    total_charged_iqd: number;
    total_topped_up_iqd: number;
}

export interface SubscriptionData {
    id: string;
    plan: string;
    status: string;
    current_period_start: string;
    current_period_end: string;
    cancel_at: string | null;
    cancelled_at: string | null;
    pending_plan: string | null;
    plan_change_at: string | null;
}

export interface PlanLimitsData {
    plan: string;
    max_orders_per_month: number;
    max_team_members: number;
    order_price_iqd: number;
    overage_price_iqd: number;
    base_price_iqd: number;
    trial_days: number;
    trial_order_cap: number;
    /** Per delivered utility message (confirmation, delivery update). */
    whatsapp_message_price_iqd: number;
    /** Per delivered marketing message (reminder, offer). */
    whatsapp_marketing_price_iqd: number;
    features: Record<string, boolean>;
    /** A merchant can pick it on the billing page (Start, Team, Business). */
    self_serve: boolean;
    sort_order: number;
    /** The plan the page steers to (Team). */
    recommended: boolean;
    /** Stores (brands) included; -1 = no limit. */
    max_stores: number;
    /** Monthly price of one extra team member; null = not sold on this plan. */
    extra_member_price_iqd: number | null;
    /** Monthly price of one POS branch; null = not sold on this plan. */
    pos_branch_price_iqd: number | null;
    /** POS branches included; -1 = no limit. */
    pos_branches_included: number;
    /** Live products the plan allows (not archived, not supplies); -1 = no limit. */
    max_products: number;
}

export interface WalletTransaction {
    id: string;
    type: string;
    amount_iqd: number;
    balance_after_iqd: number;
    description: string | null;
    payment_method: string | null;
    reference_id: string | null;
    created_at: string;
    /**
     * Gift rows only (type 'gift': free days from Fermi staff, amount 0): what
     * was given, its worth and the new end of the trial or paid period. Null
     * on every other row, and absent until the gift columns exist
     * (20261129225951), which this build is deployed before.
     */
    gift_kind?: string | null;
    gift_days?: number | null;
    gift_worth_iqd?: number | null;
    gift_until?: string | null;
}

/** Every plan's prices and limits, in the order the plans page shows them (one cache entry for the app). */
export function usePlanLimitsList() {
    return useQuery({
        queryKey: ["plan_limits"],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("plan_limits")
                .select("*")
                .order("sort_order", { ascending: true });
            if (error) throw error;
            return data as PlanLimitsData[];
        },
        staleTime: 10 * 60_000,
    });
}

export function useBilling() {
    const { tenantId } = useAuth();

    const wallet = useQuery({
        queryKey: ["wallet", tenantId],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("wallet")
                .select("balance_iqd, threshold_iqd, total_charged_iqd, total_topped_up_iqd")
                .eq("tenant_id", tenantId!)
                .single();
            if (error) throw error;
            return data as WalletData;
        },
        enabled: !!tenantId,
    });

    const subscription = useQuery({
        queryKey: ["subscription", tenantId],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("subscriptions")
                .select("id, plan, status, current_period_start, current_period_end, cancel_at, cancelled_at, pending_plan, plan_change_at")
                .eq("tenant_id", tenantId!)
                .order("created_at", { ascending: false })
                .limit(1)
                .single();
            if (error) throw error;
            return data as SubscriptionData;
        },
        enabled: !!tenantId,
    });

    const planLimits = usePlanLimitsList();

    const transactions = useQuery({
        queryKey: ["wallet_transactions", tenantId],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("wallet_transactions")
                // Every column, so the gift columns come along once they exist
                // and the read keeps working before they do (naming a missing
                // column fails the whole read).
                .select("*")
                .eq("tenant_id", tenantId!)
                .order("created_at", { ascending: false })
                .limit(50);
            if (error) throw error;
            return data as WalletTransaction[];
        },
        enabled: !!tenantId,
    });

    const isLoading = wallet.isLoading || subscription.isLoading || planLimits.isLoading;

    return {
        wallet: wallet.data ?? null,
        subscription: subscription.data ?? null,
        allPlans: planLimits.data ?? [],
        transactions: transactions.data ?? [],
        isLoading,
        refetch: () => {
            wallet.refetch();
            subscription.refetch();
            transactions.refetch();
        },
    };
}

/**
 * Real customer orders so far, the number the free trial is capped on.
 * Counted in the database by the billing rule itself (order_is_billable via
 * trial_order_count): a direct orders query here filtered on till_session_id,
 * which members may not read, so it always failed with 403.
 */
export function useTrialOrderCount(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["trial_order_count", tenantId],
        queryFn: async () => {
            if (!tenantId) return null;
            const { data, error } = await supabase.rpc("trial_order_count", { p_tenant_id: tenantId });
            if (error) throw error;
            return data;
        },
        enabled: enabled && !!tenantId,
    });
}

/** The plan's free-trial order cap (plan_limits.trial_order_cap), read where the trial banner needs it. */
export function useTrialOrderCap(plan: PlanTier | null, enabled: boolean) {
    return useQuery({
        queryKey: ["trial_order_cap", plan],
        queryFn: async () => {
            if (!plan) return null;
            const { data, error } = await supabase
                .from("plan_limits")
                .select("trial_order_cap")
                .eq("plan", plan)
                .maybeSingle();
            if (error) throw error;
            return data?.trial_order_cap ?? null;
        },
        enabled: enabled && !!plan,
        staleTime: 60 * 60 * 1000,
    });
}
