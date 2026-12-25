"use client";

// =====================================================================
// Codes, links, partners and what they are owed: reads and writes
// =====================================================================
// RLS keeps every table to the caller's store: members read codes and
// products.edit writes them; partners and their money need the finance
// permissions. The counts and balances come from database functions that
// check the membership themselves. A payment is written only by
// record_partner_payment, which also books it as an expense.
// =====================================================================

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { rowFromDraft } from "@/lib/offers/builder-model";
import {
    balanceSchema,
    codeFlagSchema,
    codeRowSchema,
    codeStatSchema,
    partnerSchema,
    paymentSchema,
    statementOrderSchema,
    type Balance,
    type CodeFlag,
    type CodeOffer,
    type CodeRow,
    type CodeStat,
    type Partner,
    type PartnerPayment,
    type StatementOrder,
} from "@/lib/offers/offer-codes";

const CODE_COLUMNS = "id, code, kind, label, offer_id, partner_id, batch_id, landing_product_id, is_active, ends_at, max_uses, once_per_phone, created_at";
const PARTNER_COLUMNS = "id, name, platform, handle, phone, commission_kind, commission_value, is_active, created_at";

const root = (tenantId: string | null) => ["offer-codes", tenantId] as const;

export function useOfferCodes() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...root(tenantId), "codes"] as const,
        enabled: !!tenantId,
        queryFn: async (): Promise<CodeRow[]> =>
            z
                .array(codeRowSchema)
                .parse(await fetchAllPages((from, to) => supabase.from("offer_codes").select(CODE_COLUMNS).eq("tenant_id", tenantId!).order("created_at", { ascending: false }).order("id").range(from, to))),
    });
}

export function useOfferCodeStats() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...root(tenantId), "stats"] as const,
        enabled: !!tenantId,
        queryFn: async (): Promise<CodeStat[]> =>
            z.array(codeStatSchema).parse(await fetchAllPages((from, to) => supabase.rpc("offer_code_stats", { _tenant_id: tenantId! }).order("code_id").range(from, to))),
    });
}

/** Codes that look misused, over the last 90 days. */
export function useOfferCodeFlags() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...root(tenantId), "flags"] as const,
        enabled: !!tenantId,
        queryFn: async (): Promise<CodeFlag[]> => {
            const { data, error } = await supabase.rpc("offer_code_flags", { _tenant_id: tenantId! });
            if (error) throw error;
            return z.array(codeFlagSchema).parse(data ?? []);
        },
    });
}

export function usePartners({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...root(tenantId), "partners"] as const,
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<Partner[]> => {
            const { data, error } = await supabase.from("offer_partners").select(PARTNER_COLUMNS).eq("tenant_id", tenantId!).order("created_at", { ascending: false });
            if (error) throw error;
            return z.array(partnerSchema).parse(data ?? []);
        },
    });
}

export function usePartnerBalances({ enabled = true }: { enabled?: boolean } = {}) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...root(tenantId), "balances"] as const,
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<Balance[]> => {
            const { data, error } = await supabase.rpc("partner_balances", { _tenant_id: tenantId! });
            if (error) throw error;
            return z.array(balanceSchema).parse(data ?? []);
        },
    });
}

export interface PartnerStatement {
    /** Newest first. */
    orders: StatementOrder[];
    payments: PartnerPayment[];
}

export function usePartnerStatement(partnerId: string | null) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...root(tenantId), "statement", partnerId] as const,
        enabled: !!tenantId && !!partnerId,
        queryFn: async (): Promise<PartnerStatement> => {
            const [orders, payments] = await Promise.all([
                fetchAllPages((from, to) =>
                    supabase.rpc("partner_statement_orders", { _tenant_id: tenantId!, _partner_id: partnerId! }).order("placed_at", { ascending: false }).order("order_id").range(from, to),
                ),
                supabase
                    .from("partner_payments")
                    .select("id, amount_iqd, paid_on, note, voided_at, created_at")
                    .eq("tenant_id", tenantId!)
                    .eq("partner_id", partnerId!)
                    .order("paid_on", { ascending: false })
                    .order("created_at", { ascending: false }),
            ]);
            if (payments.error) throw payments.error;
            return { orders: z.array(statementOrderSchema).parse(orders), payments: z.array(paymentSchema).parse(payments.data ?? []) };
        },
    });
}

/** The parts of a code the merchant sets. */
export interface NewCodes {
    codes: string[];
    kind: "code" | "link";
    label: string | null;
    batch: boolean;
    landingProductId: string | null;
    endsAt: string | null;
    maxUses: number | null;
    oncePerPhone: boolean;
}

export interface NewPartner {
    name: string;
    platform: Partner["platform"];
    handle: string | null;
    phone: string | null;
    commission_kind: Partner["commission_kind"];
    commission_value: number;
}

interface CreateInput {
    codes: NewCodes;
    /** The offer the codes open: a saved one, a new simple one, or none. */
    offer: CodeOffer;
    partner: { id: string } | NewPartner | null;
    /** The merchant saw that the new offer sells below cost. */
    confirmLoss: boolean;
}

/** One code or link by its id, or a whole batch by its own. */
export interface CodeTarget {
    batchId: string | null;
    id: string;
}
const which = (line: CodeTarget) => (line.batchId ? { batch_id: line.batchId } : { id: line.id });

const dropOffer = (tenantId: string, id: string) => supabase.from("offers").delete().eq("id", id).eq("tenant_id", tenantId);

/** The offer's id, made first when it is new; `undo` takes a new one back. */
async function openOffer(tenantId: string, offer: CodeOffer, confirmLoss: boolean): Promise<{ id: string | null; undo?: () => PromiseLike<unknown> }> {
    if (!offer) return { id: null };
    if ("id" in offer) return { id: offer.id };
    const row = { ...rowFromDraft(offer.draft, offer.name), ...(confirmLoss ? { loss_confirmed_at: new Date().toISOString() } : {}), tenant_id: tenantId };
    const { data, error } = await supabase.from("offers").insert(row).select("id").single();
    if (error) throw error;
    return { id: data.id, undo: () => dropOffer(tenantId, data.id) };
}

/** Delete the offers that no code opens any more and no order used. Answers
 *  how many had to stay. */
async function dropUnusedOffers(tenantId: string, ids: readonly string[]): Promise<number> {
    const stayed = await Promise.all(
        ids.map(async (id) => {
            const uses = await Promise.all([
                supabase.from("offer_codes").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("offer_id", id),
                supabase.from("order_offers").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("offer_id", id),
            ]);
            return uses.some((u) => u.error || u.count !== 0) || !!(await dropOffer(tenantId, id)).error;
        }),
    );
    return stayed.filter(Boolean).length;
}

/** Make codes, with the partner and the simple offer they need. When a later
 *  part is refused the earlier ones are taken back, so nothing half-made is
 *  left behind. */
export function useCreateCodes() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ codes, offer, partner, confirmLoss }: CreateInput): Promise<string[]> => {
            if (!tenantId) throw new Error("no_tenant");
            const undo: Array<() => PromiseLike<unknown>> = [];
            try {
                const opened = await openOffer(tenantId, offer, confirmLoss);
                if (opened.undo) undo.push(opened.undo);
                let partnerId = partner && "id" in partner ? partner.id : null;
                if (partner && "name" in partner) {
                    const { data, error } = await supabase
                        .from("offer_partners")
                        .insert({ ...partner, tenant_id: tenantId })
                        .select("id")
                        .single();
                    if (error) throw error;
                    const id = data.id;
                    partnerId = id;
                    undo.push(() => supabase.from("offer_partners").delete().eq("id", id).eq("tenant_id", tenantId));
                }
                const batchId = codes.batch ? crypto.randomUUID() : null;
                const { error } = await supabase.from("offer_codes").insert(
                    codes.codes.map((code) => ({
                        tenant_id: tenantId,
                        code,
                        kind: codes.kind,
                        label: codes.label,
                        offer_id: opened.id,
                        partner_id: partnerId,
                        batch_id: batchId,
                        landing_product_id: codes.landingProductId,
                        ends_at: codes.endsAt,
                        max_uses: codes.maxUses,
                        once_per_phone: codes.oncePerPhone,
                    })),
                );
                if (error) throw error;
                return codes.codes;
            } catch (error) {
                for (const step of undo.reverse()) await step();
                throw error;
            }
        },
        onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: root(tenantId) }), qc.invalidateQueries({ queryKey: ["offer-builder", tenantId] })]),
    });
}

/** What can change on a code already made; the code itself and its partner never do. */
export type CodeChange = Pick<CodeRow, "label" | "landing_product_id" | "ends_at" | "max_uses" | "once_per_phone">;

/** Change codes (a batch at once). Without `offer`, what they give stays. */
export function useUpdateCodes() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ line, change, offer, confirmLoss }: { line: CodeTarget; change: CodeChange; offer?: CodeOffer; confirmLoss: boolean }) => {
            if (!tenantId) throw new Error("no_tenant");
            const opened = offer === undefined ? null : await openOffer(tenantId, offer, confirmLoss);
            const { error } = await supabase
                .from("offer_codes")
                .update({ ...change, ...(opened ? { offer_id: opened.id } : {}) })
                .eq("tenant_id", tenantId)
                .match(which(line));
            if (error) {
                await opened?.undo?.();
                throw error;
            }
        },
        onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: root(tenantId) }), qc.invalidateQueries({ queryKey: ["offer-builder", tenantId] })]),
    });
}

/** Pause or run codes (a batch at once). */
export function useSetCodesActive() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ line, active }: { line: CodeTarget; active: boolean }) => {
            const { error } = await supabase.from("offer_codes").update({ is_active: active }).eq("tenant_id", tenantId!).match(which(line));
            if (error) throw error;
        },
        onSettled: () => qc.invalidateQueries({ queryKey: root(tenantId) }),
    });
}

/** Delete codes nobody ordered with (the database refuses the rest), and the
 *  offers named with them. Answers how many of those offers had to stay. */
export function useDeleteCodes() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ line, offerIds }: { line: CodeTarget; offerIds: readonly string[] }): Promise<number> => {
            const { error } = await supabase.from("offer_codes").delete().eq("tenant_id", tenantId!).match(which(line));
            if (error) throw error;
            return dropUnusedOffers(tenantId!, offerIds);
        },
        onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: root(tenantId) }), qc.invalidateQueries({ queryKey: ["offer-builder", tenantId] })]),
    });
}

/** Change a partner. A new commission counts for orders placed from now on:
 *  each order keeps the terms it was placed under. `codesOn` runs or pauses
 *  all their codes. */
export function useUpdatePartner() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, who, codesOn }: { id: string; who: NewPartner; codesOn?: boolean }) => {
            const { error } = await supabase.from("offer_partners").update(who).eq("id", id).eq("tenant_id", tenantId!);
            if (error) throw error;
            if (codesOn === undefined) return;
            const codes = await supabase.from("offer_codes").update({ is_active: codesOn }).eq("tenant_id", tenantId!).eq("partner_id", id);
            if (codes.error) throw codes.error;
        },
        onSettled: () => qc.invalidateQueries({ queryKey: root(tenantId) }),
    });
}

/** Delete a partner made by mistake, with their codes and the offers named.
 *  One with an order or a payment, even a payment taken back, stays: the
 *  same refusal (23503) the database gives. */
export function useDeletePartner() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, offerIds }: { id: string; offerIds: readonly string[] }): Promise<number> => {
            const paid = await supabase.from("partner_payments").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId!).eq("partner_id", id);
            if (paid.error) throw paid.error;
            if (paid.count) throw Object.assign(new Error("partner has payments"), { code: "23503" });
            const codes = await supabase.from("offer_codes").delete().eq("tenant_id", tenantId!).eq("partner_id", id);
            if (codes.error) throw codes.error;
            const { error } = await supabase.from("offer_partners").delete().eq("id", id).eq("tenant_id", tenantId!);
            if (error) throw error;
            return dropUnusedOffers(tenantId!, offerIds);
        },
        onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: root(tenantId) }), qc.invalidateQueries({ queryKey: ["offer-builder", tenantId] })]),
    });
}

/** Record money paid to a partner. `id` is made once per form, so a second
 *  tap or a resend after a lost answer never pays twice. */
export function useRecordPartnerPayment() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (p: { id: string; partnerId: string; amount: number; paidOn: string; note: string }) => {
            const { error } = await supabase.rpc("record_partner_payment", {
                _tenant_id: tenantId!,
                _id: p.id,
                _partner_id: p.partnerId,
                _amount_iqd: p.amount,
                _paid_on: p.paidOn,
                ...(p.note.trim() ? { _note: p.note.trim() } : {}),
            });
            if (error) throw error;
        },
        onSettled: () => qc.invalidateQueries({ queryKey: root(tenantId) }),
    });
}

/** Take back a payment written by mistake, with its expense. */
export function useVoidPartnerPayment() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) => {
            const { error } = await supabase.rpc("void_partner_payment", { _tenant_id: tenantId!, _id: id });
            if (error) throw error;
        },
        onSettled: () => qc.invalidateQueries({ queryKey: root(tenantId) }),
    });
}
