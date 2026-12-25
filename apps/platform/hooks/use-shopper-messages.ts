"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { findingSettings, type StoreFindingConfig } from "@scheniders/shared";
import { useAuth } from "@/components/auth/auth-provider";
import { fetchAllPages } from "@/lib/fetch-all-pages";
import { chunkIdsInLockOrder } from "@/lib/order-bulk-batches";
import { supabase } from "@/lib/supabase";

export interface ShopperQuestion {
    id: string;
    question: string;
    phone: string | null;
    answer: string | null;
    is_public: boolean;
    created_at: string;
    product: { name: string; image_url: string | null } | null;
}

export interface ShopperWish {
    id: string;
    wanted: string;
    searched: string | null;
    phone: string | null;
    handled_at: string | null;
    created_at: string;
}

const PAGE = 1000;
/** Ids changed by one request: they travel in its address, which has a limit. */
const IDS_AT_ONCE = 100;

/** Every question asked in this shop, newest first. */
export function useShopperQuestions() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["shopper-questions", tenantId],
        enabled: !!tenantId,
        queryFn: () =>
            fetchAllPages<ShopperQuestion>(async (offset) => {
                const { data, error, count } = await supabase
                    .from("product_questions")
                    .select("id, question, phone, answer, is_public, created_at, product:products(name, image_url)", { count: "exact" })
                    .eq("tenant_id", tenantId ?? "")
                    .order("created_at", { ascending: false })
                    .order("id")
                    .range(offset, offset + PAGE - 1);
                if (error) throw error;
                // The untyped client reads the one product as a list.
                return { rows: (data ?? []) as unknown as ShopperQuestion[], total: count ?? 0 };
            }),
    });
}

/** Everything shoppers looked for here and did not find, newest first. */
export function useShopperWishes() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["shopper-wishes", tenantId],
        enabled: !!tenantId,
        queryFn: () =>
            fetchAllPages<ShopperWish>(async (offset) => {
                const { data, error, count } = await supabase
                    .from("product_wishes")
                    .select("id, wanted, searched, phone, handled_at, created_at", { count: "exact" })
                    .eq("tenant_id", tenantId ?? "")
                    .order("created_at", { ascending: false })
                    .order("id")
                    .range(offset, offset + PAGE - 1);
                if (error) throw error;
                return { rows: data, total: count ?? 0 };
            }),
    });
}

/** Whether the live store shows the questions part. */
export function useQuestionsSwitchedOn() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["shopper-questions-on", tenantId],
        enabled: !!tenantId,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("tenants")
                .select("finding:store_config_v2->commerce->finding")
                .eq("id", tenantId ?? "")
                .maybeSingle();
            if (error) throw error;
            return findingSettings({ finding: (data?.finding ?? undefined) as StoreFindingConfig | undefined }).questions;
        },
    });
}

/** Answer, show, close and delete. RLS keeps every write to this shop and to
 *  people who may edit products; a write that changed nothing is refused. */
export function useShopperMessageActions() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    const refresh = async (): Promise<void> => {
        await Promise.all([
            qc.invalidateQueries({ queryKey: ["shopper-questions", tenantId] }),
            qc.invalidateQueries({ queryKey: ["shopper-wishes", tenantId] }),
        ]);
    };
    const must = (changed: { data: { id: string }[] | null; error: Error | null }): void => {
        if (changed.error) throw changed.error;
        if (!changed.data?.length) throw new Error("Nothing was changed");
    };

    const answer = useMutation({
        mutationFn: async (v: { id: string; answer: string; isPublic: boolean }) => {
            must(await supabase.from("product_questions")
                .update({ answer: v.answer, is_public: v.isPublic, answered_at: new Date().toISOString() })
                .eq("id", v.id).eq("tenant_id", tenantId ?? "").select("id"));
        },
        onSuccess: refresh,
    });
    const show = useMutation({
        mutationFn: async (v: { id: string; isPublic: boolean }) => {
            must(await supabase.from("product_questions")
                .update({ is_public: v.isPublic }).eq("id", v.id).eq("tenant_id", tenantId ?? "").select("id"));
        },
        onSuccess: refresh,
    });
    // Many at once can stop halfway: the lists are read again either way.
    const closeWishes = useMutation({
        mutationFn: async (v: { ids: readonly string[]; done: boolean }) => {
            const handled_at = v.done ? new Date().toISOString() : null;
            for (const ids of chunkIdsInLockOrder(v.ids, IDS_AT_ONCE)) {
                must(await supabase.from("product_wishes").update({ handled_at }).in("id", ids).eq("tenant_id", tenantId ?? "").select("id"));
            }
        },
        onSettled: refresh,
    });
    const remove = useMutation({
        mutationFn: async (v: { ids: readonly string[]; from: "product_questions" | "product_wishes" }) => {
            for (const ids of chunkIdsInLockOrder(v.ids, IDS_AT_ONCE)) {
                must(await supabase.from(v.from).delete().in("id", ids).eq("tenant_id", tenantId ?? "").select("id"));
            }
        },
        onSettled: refresh,
    });
    return { answer, show, closeWishes, remove, busy: answer.isPending || show.isPending || closeWishes.isPending || remove.isPending };
}
