"use client";

import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { authedFetch } from "@/lib/authed-fetch";
import { orderKeys } from "@/hooks/use-orders-query";
import { primeShipmentsKey } from "@/hooks/use-prime-shipments";
import { PRIME_RECEIVED_METHODS, type PrimeReceivedMethod } from "@/lib/prime/money-state";
import { primeReadError, retryPrimeRead } from "@/lib/prime/read-error";

const summarySchema = z.object({
    parcels: z.number(),
    matched: z.number(),
    different: z.number(),
    unknown: z.number(),
    collect: z.number(),
    fees: z.number(),
    net: z.number(),
    diff: z.number(),
});
export type PrimeStatementSummaryView = z.infer<typeof summarySchema>;

const checkSchema = z.object({ parcels: z.number(), matched: z.number(), different: z.number(), unknown: z.number(), diff: z.number() });
const approvalSchema = z.object({ at: z.string(), source: z.enum(["app", "pdf"]), importId: z.string(), closed: z.number() });
export type PrimeApprovalView = z.infer<typeof approvalSchema>;
const receivedSchema = z.object({ on: z.string(), method: z.enum(PRIME_RECEIVED_METHODS), by: z.string().nullable() });

const entrySchema = z.object({
    id: z.number(),
    amount: z.number(),
    at: z.string().nullable(),
    /** Prime's own mark that the money was handed over. */
    confirmed: z.boolean(),
    remarks: z.string().nullable(),
    /** How its parcels matched our orders when last checked; null until someone opens it or the watch reads it. */
    check: checkSchema.nullable(),
    /** Already closed in our books (approved here or imported from the PDF). */
    approval: approvalSchema.nullable(),
    /** The store's tick that the money arrived. */
    received: receivedSchema.nullable(),
});
export type PrimeStatementEntryView = z.infer<typeof entrySchema>;

const listAnswer = z.union([
    z.object({ success: z.literal(true), connected: z.literal(false) }),
    z.object({
        success: z.literal(true),
        connected: z.literal(true),
        statements: z.array(entrySchema),
        latest: z.object({ id: z.number(), summary: summarySchema }).nullable(),
    }),
]);

const rowSchema = z.object({
    caseId: z.number().nullable(),
    receipt: z.string().nullable(),
    ours: z
        .object({
            orderId: z.string(),
            orderNumber: z.string(),
            customerName: z.string().nullable(),
            collect: z.number().nullable(),
            fee: z.number().nullable(),
            status: z.string(),
            linked: z.boolean(),
            paysCustomer: z.boolean().optional(),
        })
        .nullable(),
    primeCollect: z.number(),
    primeFee: z.number(),
    primeNet: z.number(),
    diff: z.number().nullable(),
    kind: z.enum(["match", "different", "unknown"]),
});
export type PrimeStatementRowView = z.infer<typeof rowSchema>;

const oneAnswer = z.object({
    success: z.literal(true),
    connected: z.literal(true),
    statement: z.object({ rows: z.array(rowSchema), summary: summarySchema }),
    approval: approvalSchema.nullable(),
});

async function getJson<T>(url: string, token: string, schema: z.ZodType<T>): Promise<T> {
    const res = await authedFetch(url);
    if (!res.ok) throw await primeReadError(res, "Prime statements");
    return schema.parse(await res.json());
}

/** Prime's payments to the store and the newest one's match against our orders (admins only). */
export function usePrimeStatements(enabled: boolean) {
    const { session, tenantId } = useAuth();
    const token = session?.access_token;
    return useQuery({
        queryKey: ["prime-statements", tenantId],
        enabled: enabled && !!token,
        staleTime: 5 * 60_000,
        retry: retryPrimeRead,
        queryFn: () => getJson("/api/prime/statements", token ?? "", listAnswer),
    });
}

/** One payment's parcels, each matched to its order. */
export function usePrimeStatement(id: number | null) {
    const { session, tenantId } = useAuth();
    const token = session?.access_token;
    return useQuery({
        queryKey: ["prime-statements", tenantId, id],
        enabled: id !== null && !!token,
        staleTime: 5 * 60_000,
        retry: retryPrimeRead,
        queryFn: () => getJson(`/api/prime/statements?id=${id}`, token ?? "", oneAnswer),
    });
}

const actionAnswer = z.union([
    z.object({
        success: z.literal(true),
        outcome: z.union([
            z.object({ kind: z.literal("approved"), completed: z.number(), importId: z.string() }),
            z.object({ kind: z.literal("already"), approval: approvalSchema }),
            z.object({ kind: z.literal("accepted"), price: z.number() }),
            z.object({ kind: z.literal("fee_accepted"), fee: z.number() }),
            z.object({ kind: z.literal("same") }),
            z.object({ kind: z.literal("received"), received: receivedSchema }),
            z.object({ kind: z.literal("not_received") }),
        ]),
    }),
    z.object({
        success: z.literal(false),
        reason: z.enum(["prime_unreachable", "prime_rejected", "not_connected", "unknown_payment", "not_on_payment", "conflict", "prepaid", "pays_customer", "future_day"]),
        message: z.string().optional(),
    }),
]);
export type PrimeStatementActionAnswer = z.infer<typeof actionAnswer>;

export type PrimeStatementAction =
    | { action: "approve"; id: number }
    | { action: "accept_price"; id: number; orderId: string }
    | { action: "accept_fee"; id: number; orderId: string }
    | { action: "received"; id: number; on: string; method: PrimeReceivedMethod }
    | { action: "not_received"; id: number };

/**
 * Closes a payment's matched orders as paid, takes Prime's collected amount
 * as one order's price or its charge as the parcel's fee, or notes that the payment's money arrived. Each
 * refreshes the payment and its list.
 */
export function usePrimeStatementAction() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: PrimeStatementAction): Promise<PrimeStatementActionAnswer> => {
            const res = await authedFetch("/api/prime/statements", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const parsed = actionAnswer.safeParse(await res.json().catch(() => null));
            if (!parsed.success) throw new Error(`Prime statement action failed: ${res.status}`);
            return parsed.data;
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: ["prime-statements", tenantId] }),
    });
}

const undoAnswer = z.object({ success: z.literal(true), data: z.object({ restored: z.number(), changedSince: z.number() }) });

/**
 * Takes an approval back (the delivery history's rollback): its orders return
 * to the status they had, except the ones someone changed since. The payment
 * waits for approval again.
 */
export function usePrimeApprovalUndo() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (importId: string) => {
            const res = await authedFetch("/api/delivery-import/rollback", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ importId }),
            });
            const parsed = undoAnswer.safeParse(await res.json().catch(() => null));
            if (!parsed.success) throw new Error(`Prime approval undo failed: ${res.status}`);
            return parsed.data.data;
        },
        onSettled: () =>
            Promise.all([
                queryClient.invalidateQueries({ queryKey: ["prime-statements", tenantId] }),
                queryClient.invalidateQueries({ queryKey: primeShipmentsKey(tenantId) }),
                queryClient.invalidateQueries({ queryKey: orderKeys.all }),
            ]),
    });
}
