"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/upload-file";
import { useAuth } from "@/components/auth/auth-provider";
import { billingLockKey } from "@/lib/frame-reads";

export const TOPUP_METHODS = ["zain_cash", "qi_card"] as const;
export type TopupMethod = (typeof TOPUP_METHODS)[number];

/** Limits the database enforces on a request; the form checks them first. */
export const TOPUP_MIN_IQD = 1_000;
export const TOPUP_MAX_IQD = 10_000_000;
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
/** How often a page re-reads the receipts while one waits, so the line moves by itself. */
const WAITING_REFRESH_MS = 30_000;
/** Requests a shop may have waiting for review at once (database trigger enforces it). */
export const TOPUP_MAX_WAITING = 3;

/** Thrown when the shop already has TOPUP_MAX_WAITING requests waiting. */
export class TopupWaitingLimitError extends Error {
    constructor() {
        super("topup_pending_limit");
        this.name = "TopupWaitingLimitError";
    }
}

const RECEIPT_EXT: Readonly<Record<string, string>> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "application/pdf": "pdf",
};

export type ReceiptProblem = "type" | "size";

/** Why a file cannot be a receipt, or null when it can. */
export function receiptProblem(file: Pick<File, "type" | "size">): ReceiptProblem | null {
    if (!RECEIPT_EXT[file.type]) return "type";
    if (file.size > RECEIPT_MAX_BYTES) return "size";
    return null;
}

/** One field our team fills in (staff console, Settings); null until it is. */
const detail = z.string().nullable().default(null);

const paymentDetailsSchema = z.object({
    zain_cash: detail,
    qi_card: detail,
    /** The name on the Qi account, so the shop can check it before sending. */
    qi_card_name: detail,
    /** Digits with the country code, for a wa.me link. */
    support_whatsapp: detail,
    working_hours: detail,
    /** Printed at the top of every receipt and invoice. */
    legal_name: detail,
});
export type TopupPaymentDetails = z.infer<typeof paymentDetailsSchema>;

export interface TopupRequest {
    id: string;
    amount_iqd: number;
    method: TopupMethod;
    created_at: string;
    decided_at: string | null;
    outcome: "approved" | "rejected" | null;
    /** What our team found had arrived and added; can differ from amount_iqd. */
    credited_iqd: number | null;
    /** Why our team refused the receipt, in their words. */
    reject_reason: string | null;
    /** The payment receipt's number, given on approval. */
    receipt_no: number | null;
}

const NO_REQUESTS: TopupRequest[] = [];

const REQUEST_COLUMNS = "id, amount_iqd, method, created_at, decided_at, outcome, credited_iqd, reject_reason, receipt_no";

/**
 * The receipt file's SHA-256, in hex. Staff are warned when the same file
 * comes in twice (from this shop or another one).
 */
export async function receiptSha256(file: Blob): Promise<string> {
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Days of spend a suggested top-up covers on top of the plan. */
export const SUGGESTED_SPEND_DAYS = 30;

/**
 * What the pay form suggests (Fermi B3): `plan` covers the next plan payment;
 * `month` covers it and a month of delivered-order fees and WhatsApp messages
 * at the shop's last 7 days.
 */
export interface TopupSuggestion {
    amount: number;
    covers: "plan" | "month";
}

/**
 * The next plan payment plus SUGGESTED_SPEND_DAYS of the shop's daily spend,
 * minus the wallet, in whole thousands and never under the smallest top-up.
 * Null when the wallet already covers it (or the price is not known yet).
 */
export function suggestedTopup(priceIqd: number | null, balanceIqd: number, dailySpendIqd: number | null = null): TopupSuggestion | null {
    if (priceIqd === null) return null;
    const daily = dailySpendIqd !== null && dailySpendIqd > 0 ? dailySpendIqd : 0;
    const need = priceIqd + SUGGESTED_SPEND_DAYS * daily - balanceIqd;
    if (need <= 0) return null;
    return {
        amount: Math.min(TOPUP_MAX_IQD, Math.max(TOPUP_MIN_IQD, Math.ceil(need / 1000) * 1000)),
        covers: daily > 0 ? "month" : "plan",
    };
}

/**
 * The receipt a shop is following: its newest one, while our team checks it
 * or once they refused it. Null when the newest one was accepted: its money
 * is in the wallet then.
 */
export function followedTopup(requests: readonly TopupRequest[]): TopupRequest | null {
    const newest = requests[0];
    return newest && newest.outcome !== "approved" ? newest : null;
}

/**
 * Follows the waiting receipts while the page is open: when one is accepted,
 * everything its money changes is read again (the lock, the wallet, the plan)
 * and `onAccepted` hears which one it was.
 */
export function useTopupAccepted(requests: readonly TopupRequest[], onAccepted?: (id: string) => void): void {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const waiting = useRef<ReadonlySet<string>>(new Set());
    useEffect(() => {
        const accepted = requests.find((r) => r.outcome === "approved" && waiting.current.has(r.id));
        waiting.current = new Set(requests.filter((r) => r.outcome === null).map((r) => r.id));
        if (!accepted) return;
        for (const queryKey of [billingLockKey(tenantId), ["tenant", tenantId], ["wallet"], ["wallet_transactions"], ["subscription"]]) {
            void queryClient.invalidateQueries({ queryKey });
        }
        onAccepted?.(accepted.id);
    }, [requests, onAccepted, queryClient, tenantId]);
}

/** Whether the shop may send another request, given its recent ones. */
export function hasRoomForTopup(requests: readonly Pick<TopupRequest, "outcome">[]): boolean {
    return requests.filter((r) => r.outcome === null).length < TOPUP_MAX_WAITING;
}

export function useWalletTopup() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();

    /** Where shops send the money; set by our team. Null fields mean not set yet. */
    const paymentDetails = useQuery({
        queryKey: ["topup_payment_details"],
        queryFn: async () => {
            const { data, error } = await supabase.rpc("get_topup_payment_details");
            if (error) throw error;
            return paymentDetailsSchema.parse(data ?? {});
        },
        staleTime: 5 * 60_000,
    });

    const requests = useQuery({
        queryKey: ["wallet_topup_requests", tenantId],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("wallet_topup_requests")
                .select(REQUEST_COLUMNS)
                .eq("tenant_id", tenantId!)
                .order("created_at", { ascending: false })
                .limit(20);
            if (error) throw error;
            return data as TopupRequest[];
        },
        enabled: !!tenantId,
        refetchInterval: (query) => (query.state.data?.some((r) => r.outcome === null) ? WAITING_REFRESH_MS : false),
    });

    const submit = useMutation({
        mutationFn: async (input: { amount: number; method: TopupMethod; file: File }) => {
            if (!tenantId) throw new Error("No shop selected");
            const ext = RECEIPT_EXT[input.file.type];
            if (!ext) throw new Error("Unsupported receipt type");
            // Checked before the upload so a refused request leaves no stray receipt behind.
            if (!hasRoomForTopup(requests.data ?? [])) throw new TopupWaitingLimitError();
            const sha256 = await receiptSha256(input.file);
            // The folder must be the shop's id: storage and the table both check it.
            const path = `${tenantId}/${crypto.randomUUID()}.${ext}`;
            await uploadFile("wallet-receipts", path, input.file, { contentType: input.file.type });
            const { data, error } = await supabase
                .from("wallet_topup_requests")
                .insert({
                    tenant_id: tenantId,
                    amount_iqd: input.amount,
                    method: input.method,
                    receipt_path: path,
                    receipt_sha256: sha256,
                })
                .select(REQUEST_COLUMNS)
                .single();
            if (error?.message === "topup_pending_limit") throw new TopupWaitingLimitError();
            if (error) throw error;
            return data as TopupRequest;
        },
        // In the list at once, so the form turns into the line that follows it.
        onSuccess: (sent) => {
            const queryKey = ["wallet_topup_requests", tenantId];
            queryClient.setQueryData<TopupRequest[]>(queryKey, (list = []) => [sent, ...list]);
            queryClient.invalidateQueries({ queryKey });
        },
    });

    return {
        paymentDetails: paymentDetails.data ?? null,
        paymentDetailsLoading: paymentDetails.isLoading,
        requests: requests.data ?? NO_REQUESTS,
        requestsLoading: requests.isLoading,
        submit,
    };
}
