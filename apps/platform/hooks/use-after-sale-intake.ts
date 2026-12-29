"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { receiveAfterSaleItemAction, undoReceiveAfterSaleItemAction } from "@/app/actions/after-sale";
import { productKeys } from "@/hooks/use-products-query";
import { DEFAULT_OVERDUE_DAYS, DISPOSITION_CONDITION, LOSS_DISPOSITIONS, TAKEN_IN_DAYS, TAKEN_IN_MAX } from "@/lib/after-sale/intake";
import { freshAccessToken } from "@/lib/authed-fetch";

const pendingBackSchema = z.array(z.object({
    id: z.string(),
    name: z.string(),
    /** The size or colour, when the line has one. */
    variant_name: z.string().nullable(),
    qty: z.number(),
    amount: z.number(),
    created_at: z.string(),
    original_line_index: z.number().nullable(),
    original: z.object({ items: z.array(z.object({ is_open_box: z.unknown() }).partial()).nullable().catch(null) }).nullable(),
    child: z.object({ id: z.string(), order_id: z.string(), status: z.string(), customer_name: z.string(), is_return: z.boolean().nullable() }),
}).transform(({ original, original_line_index: line, ...row }) => ({
    ...row,
    /** The piece was sold from the open boxes. */
    wasOpenBox: line !== null && original?.items?.[line]?.is_open_box === true,
})));

/** A line expected back that nobody has received yet. */
export type PendingBackItem = z.output<typeof pendingBackSchema>[number];

const takenInSchema = z.array(z.object({
    id: z.string(),
    name: z.string(),
    variant_name: z.string().nullable(),
    qty: z.number(),
    disposition: z.enum(["restock", "open_box", "write_off", "not_returned"]),
    settled_at: z.string(),
    received_by: z.string().nullable(),
    child: z.object({ id: z.string(), order_id: z.string(), customer_name: z.string().nullable(), is_return: z.boolean().nullable() }),
}).transform(({ disposition, ...row }) => ({ ...row, condition: DISPOSITION_CONDITION[disposition] })));

/** A line already taken in, or marked as never sent back. */
export type TakenInItem = z.output<typeof takenInSchema>[number];

const settingsSchema = z
    .object({ after_sale: z.object({ overdue_days: z.int().min(1) }).partial().optional() })
    .loose();

export const afterSaleIntakeKeys = {
    pending: (tenantId: string | null) => ["after-sale-intake", tenantId] as const,
    customerLosses: (tenantId: string | null, phone: string | null) => ["after-sale-losses", tenantId, phone] as const,
};

/** Child orders that never left or were called off: nothing is coming back. */
const DEAD_CHILD_STATUSES = ["cancelled", "rejected", "refund_failed"];

/**
 * Lines expected back that nobody has received yet, oldest first, with the
 * store's overdue limit, and the ones taken in lately, newest first.
 */
export function useAfterSaleIntake(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: afterSaleIntakeKeys.pending(tenantId),
        enabled: enabled && !!tenantId,
        staleTime: 30 * 1000,
        queryFn: async (): Promise<{ items: PendingBackItem[]; takenIn: TakenInItem[]; overdueDays: number }> => {
            if (!tenantId) throw new Error("No active tenant");
            const takenInSince = new Date(Date.now() - TAKEN_IN_DAYS * 24 * 60 * 60 * 1000).toISOString();
            const [items, takenIn, tenant] = await Promise.all([
                supabase
                    .from("after_sale_items")
                    .select("id, name, variant_name, qty, amount, created_at, original_line_index, original:orders!after_sale_items_original_order_id_fkey(items), child:orders!after_sale_items_order_id_fkey!inner(id, order_id, status, customer_name, is_return, deleted_at)")
                    .eq("tenant_id", tenantId)
                    .eq("direction", "back")
                    .eq("expects_back", true)
                    .is("disposition", null)
                    .is("child.deleted_at", null)
                    .not("child.status", "in", `(${DEAD_CHILD_STATUSES.join(",")})`)
                    .order("created_at", { ascending: true }),
                supabase
                    .from("after_sale_items")
                    .select("id, name, variant_name, qty, disposition, settled_at, received_by, child:orders!after_sale_items_order_id_fkey!inner(id, order_id, customer_name, is_return, deleted_at)")
                    .eq("tenant_id", tenantId)
                    .gte("settled_at", takenInSince)
                    .is("child.deleted_at", null)
                    .order("settled_at", { ascending: false })
                    .limit(TAKEN_IN_MAX),
                supabase.from("tenants").select("settings").eq("id", tenantId).maybeSingle(),
            ]);
            if (items.error) throw items.error;
            if (takenIn.error) throw takenIn.error;
            if (tenant.error) throw tenant.error;
            const settings = settingsSchema.safeParse(tenant.data?.settings ?? {});
            return {
                items: pendingBackSchema.parse(items.data),
                takenIn: takenInSchema.parse(takenIn.data),
                overdueDays: (settings.success && settings.data.after_sale?.overdue_days) || DEFAULT_OVERDUE_DAYS,
            };
        },
    });
}

/** Runs one intake step, then everything that shows the piece reads again: the lists, the customer's warning, the stock, the order's history. */
function useIntakeStep<Input, Done extends { success: true }>(step: (input: Input, accessToken: string) => Promise<Done | { success: false; error: string }>) {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (input: Input) => {
            const result = await step(input, await freshAccessToken());
            if (!result.success) throw new Error(result.error);
            return result;
        },
        onSuccess: () => {
            for (const queryKey of [afterSaleIntakeKeys.pending(tenantId), ["after-sale-losses"], productKeys.lists(), ["order-activity"]]) {
                void queryClient.invalidateQueries({ queryKey });
            }
        },
    });
}

export const useReceiveAfterSaleItem = () => useIntakeStep(receiveAfterSaleItemAction);
export const useUndoReceiveAfterSaleItem = () => useIntakeStep(undoReceiveAfterSaleItemAction);

/**
 * Items this customer damaged or never sent back on an earlier swap or
 * refund (Ali, 2026-10-27: record the loss and flag the customer, no charge).
 */
export function useCustomerAfterSaleLosses(phone: string | null | undefined) {
    const { tenantId } = useAuth();
    const key = phone?.trim() || null;
    return useQuery({
        queryKey: afterSaleIntakeKeys.customerLosses(tenantId, key),
        enabled: !!tenantId && !!key,
        staleTime: 60 * 1000,
        queryFn: async (): Promise<number> => {
            if (!tenantId || !key) return 0;
            const { count, error } = await supabase
                .from("after_sale_items")
                .select("id, original:orders!after_sale_items_original_order_id_fkey!inner(phone), child:orders!after_sale_items_order_id_fkey!inner(status, deleted_at)", { count: "exact", head: true })
                .eq("tenant_id", tenantId)
                .in("disposition", [...LOSS_DISPOSITIONS])
                // A refund that was called off or trashed says nothing about the customer.
                .is("child.deleted_at", null)
                .not("child.status", "in", `(${DEAD_CHILD_STATUSES.join(",")})`)
                .eq("original.phone", key);
            if (error) throw error;
            return count ?? 0;
        },
    });
}
