"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { creditBookSchema, creditPhone, givenCreditSchema, type CreditReason } from "@/lib/customer-credit";
import { readCreditCard, readOrderCredit } from "@/lib/customer-credit-reads";
import { supabase } from "@/lib/supabase";

export const creditKey = (tenantId: string | null | undefined) => ["customer-credit", tenantId] as const;

/** The sorry credit on one number: what waits, what this person may give, the last ones. */
export function useCreditCard(phone: string | null | undefined, enabled = true) {
    const { tenantId } = useAuth();
    const number = creditPhone(phone);
    return useQuery({
        queryKey: [...creditKey(tenantId), "card", number] as const,
        enabled: enabled && !!tenantId && !!number,
        staleTime: 30_000,
        queryFn: () => readCreditCard(supabase, tenantId ?? "", number ?? ""),
    });
}

export interface CreditToGive {
    /** Made with the panel, so a press sent twice gives once. */
    id: string;
    phone: string;
    customerName: string;
    amount: number;
    reason: CreditReason;
    note?: string;
    /** The order that went wrong, when it is given from one. */
    orderId?: string;
}

export function useGiveCredit() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (credit: CreditToGive) => {
            const { data, error } = await supabase.rpc("give_customer_credit", {
                p_tenant_id: tenantId ?? "",
                p_id: credit.id,
                p_phone: credit.phone,
                p_customer_name: credit.customerName,
                p_amount_iqd: credit.amount,
                p_reason: credit.reason,
                p_note: credit.note,
                p_order_id: credit.orderId,
            });
            if (error) throw error;
            return givenCreditSchema.parse(data);
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: creditKey(tenantId) }),
    });
}

/** False when it was already taken back (or never this person's to take). */
export function useTakeBackCredit() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) => {
            const { data, error } = await supabase.rpc("take_back_customer_credit", { p_tenant_id: tenantId ?? "", p_id: id });
            if (error) throw error;
            return data;
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: creditKey(tenantId) }),
    });
}

/** The sorry credit an order took (readOrderCredit). */
export function useOrderCredit(orderId: string, enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...creditKey(tenantId), "order", orderId] as const,
        enabled: enabled && !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: () => readOrderCredit(supabase, tenantId ?? "", orderId),
    });
}

/** Every credit, this month's sums and the limits. The database takes an admin for it. */
export function useCreditBook(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...creditKey(tenantId), "book"] as const,
        enabled: enabled && !!tenantId,
        staleTime: 30_000,
        queryFn: async () => {
            const { data, error } = await supabase.rpc("customer_credit_book", { p_tenant_id: tenantId ?? "" });
            if (error) throw error;
            return creditBookSchema.parse(data);
        },
    });
}

export function useSaveCreditRules() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (rules: { staffMax: number; days: number }) => {
            const { error } = await supabase.rpc("set_customer_credit_rules", { p_tenant_id: tenantId ?? "", p_staff_max_iqd: rules.staffMax, p_days: rules.days });
            if (error) throw error;
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: creditKey(tenantId) }),
    });
}
