"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import type { CustomerReliability } from "@/components/customers/detail/value-risk-banner";
import { normalizePhoneForSearch } from "@/lib/order-utils";
import { storedPhoneVariants } from "@/lib/order-server-search";
import { supabase } from "@/lib/supabase";
import type { CommunityRating, TrustTier } from "@/types/customer";
import type { Database } from "@scheniders/supabase/database.types";

export type ProfileOrder = {
    id: string;
    order_id: string;
    created_at: string;
    items: unknown;
    price: number | null;
    delivery_fee: number | null;
    discount_amount: number | null;
    payment_status: string | null;
    status: string;
    is_return: boolean | null;
    governorate_code: string | null;
};

type ProfileTag = { id: string; name: string; color: string };
type OrderHistoryRow = Database["public"]["Functions"]["get_customer_order_history"]["Returns"][number];

/** Everything the shop knows of one customer, by phone. */
export function useCustomerProfile(phone: string) {
    // Every read is pinned to the store being worked in, so a phone that is a
    // customer of two stores never merges their orders, notes and trust.
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["customer-profile", tenantId, phone],
        enabled: !!tenantId,
        queryFn: async () => {
            if (!tenantId) throw new Error("No active store");
            const normalized = normalizePhoneForSearch(phone);
            const variants = storedPhoneVariants(normalized);

            const [trustRes, aggRes, notesRes, tagsRes, blacklistRes, reliabilityRes, ordersRes, ratingsRes] = await Promise.all([
                supabase.from("customer_trust").select("trust_score, trust_tier, delivery_success_rate")
                    .eq("tenant_id", tenantId).eq("phone", normalized).maybeSingle(),
                // mv_customer_metrics is keyed by the normalized phone.
                supabase.from("customer_aggregates").select("*")
                    .eq("tenant_id", tenantId).eq("customer_phone", normalized).maybeSingle(),
                supabase.from("customer_notes").select("*")
                    .eq("tenant_id", tenantId).in("customer_phone", variants)
                    .order("created_at", { ascending: false }),
                supabase.from("customer_tag_assignments").select("tag:customer_tags!customer_tag_assignments_tag_same_store_fkey(*)")
                    .eq("tenant_id", tenantId).in("customer_phone", variants),
                supabase.from("blacklist").select("phone")
                    .eq("tenant_id", tenantId).in("phone", variants).limit(1),
                // Totals and counts use the same delivered-only rule as the list.
                supabase.rpc("get_customer_reliability", { p_phone: normalized }),
                // Matched on the normalized phone in the active store, so orders
                // stored as "07… " or 9640… are listed too.
                supabase.rpc("get_customer_order_history", { p_phone: normalized })
                    .order("created_at", { ascending: false })
                    .limit(200),
                supabase.from("community_ratings").select("*")
                    .eq("tenant_id", tenantId).in("customer_phone", variants)
                    .order("created_at", { ascending: false }),
            ]);
            for (const res of [trustRes, aggRes, notesRes, tagsRes, blacklistRes, reliabilityRes, ordersRes, ratingsRes]) {
                if (res.error) throw res.error;
            }

            const trust = trustRes.data;
            const agg = aggRes.data;
            const reliability = (reliabilityRes.data as CustomerReliability[] | null)?.[0] ?? null;
            const orders: ProfileOrder[] = ((ordersRes.data ?? []) as OrderHistoryRow[]).map((o) => ({
                id: o.id, order_id: o.order_id, created_at: o.created_at, items: o.items, price: o.price,
                delivery_fee: o.delivery_fee, discount_amount: o.discount_amount, payment_status: o.payment_status, status: o.status, is_return: o.is_return, governorate_code: o.governorate_code,
            }));
            const totalOrders = Number(reliability?.total_orders ?? 0);
            const completed = Number(reliability?.completed_count ?? 0);

            return {
                phone: normalized,
                name: agg?.latest_name ?? null,
                city: agg?.latest_city ?? null,
                governorate: agg?.latest_governorate ?? null,
                secondaryPhone: agg?.latest_secondary_phone ?? null,
                addressDetails: agg?.latest_address_details ?? null,
                totalOrders,
                totalSpent: Number(reliability?.total_spent ?? 0),
                lastOrderDate: agg?.last_order_date ?? orders[0]?.created_at ?? null,
                firstOrderDate: agg?.first_order_date ?? orders[orders.length - 1]?.created_at ?? null,
                // Same neutral default as the list until the trust engine has scored them.
                // No trust row yet means not scored, not an average 50.
                trustScore: trust?.trust_score ?? null,
                trustTier: (trust?.trust_tier ?? "new") as TrustTier,
                // The trust engine's rate counts finished orders only (in-flight
                // ones have not failed); without a trust row, fall back to all orders.
                deliverySuccessRate: trust
                    ? Number(trust.delivery_success_rate ?? 0)
                    : totalOrders > 0 ? (completed / totalOrders) * 100 : 0,
                totalCompleted: completed,
                isBlacklisted: (blacklistRes.data ?? []).length > 0,
                notes: notesRes.data ?? [],
                ratings: (ratingsRes.data ?? []) as CommunityRating[],
                tags: ((tagsRes.data ?? []) as unknown as { tag: ProfileTag | null }[])
                    .flatMap((ta) => (ta.tag ? [ta.tag] : [])),
                orders,
                reliability,
            };
        },
        staleTime: 5 * 60 * 1000,
    });
}
