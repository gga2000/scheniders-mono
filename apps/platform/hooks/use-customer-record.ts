"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { RiskLevel, ValueTier } from "@/lib/customer-reliability";

export interface CustomerRecord {
    total_orders: number;
    completed_count: number;
    cancelled_count: number;
    no_response_count: number;
    rejected_count: number;
    returned_count: number;
    refund_count: number;
    recent_severe_count: number;
    is_blacklisted: boolean;
    value_tier: ValueTier;
    risk_level: RiskLevel;
}

type CustomerRecordState =
    /** The number is not whole yet. */
    | { state: "waiting" }
    | { state: "checking" }
    /** Not a new customer: nobody knows. */
    | { state: "failed"; retry: () => void }
    | { state: "new" }
    | { state: "known"; record: CustomerRecord; /** Of all their orders, how many arrived. */ receivedPercent: number };

/** A number as the check takes it: its digits, without the country code or the first 0. */
const checkDigits = (phone: string): string => phone.replace(/\D/g, "").replace(/^(964|0)/, "");
const WHOLE_NUMBER_DIGITS = 9;

/** How a customer's earlier orders went, from their phone number: read while a new order is typed, before cash on delivery goes to someone who refuses parcels. */
export function useCustomerRecord(phone: string): CustomerRecordState {
    const digits = checkDigits(phone);
    const enabled = digits.length >= WHOLE_NUMBER_DIGITS;

    const { data, isPending, isLoadingError, refetch } = useQuery({
        queryKey: ["order-customer-reliability", digits],
        enabled,
        staleTime: 60 * 1000,
        queryFn: async (): Promise<CustomerRecord | null> => {
            const { data, error } = await supabase.rpc("get_customer_reliability", { p_phone: digits });
            if (error) throw error;
            const rows = (data as CustomerRecord[]) ?? [];
            return rows[0] ?? null;
        },
    });

    if (!enabled) return { state: "waiting" };
    if (isLoadingError) return { state: "failed", retry: () => void refetch() };
    if (isPending) return { state: "checking" };
    if (!data || data.total_orders === 0) return { state: "new" };
    return { state: "known", record: data, receivedPercent: Math.round((data.completed_count / data.total_orders) * 100) };
}
