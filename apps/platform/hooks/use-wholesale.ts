"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { useErrorText } from "@/hooks/use-error-text";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { wholesaleCalls, type WholesaleCalls } from "@/lib/wholesale/calls";
import { refusalText } from "@/lib/wholesale/refusal-text";
import { accountSchema, billSchema, freshSchema, goodsSchema, homeSchema, listsSchema, meltSchema, moneySchema, paperSchema, reportSchema, sidesSchema, type Answer, type Done } from "@/lib/wholesale/schemas";

const keyOf = (tenantId: string | null | undefined, ...part: string[]) => ["wholesale", tenantId, ...part];

/** One wholesale read, for the shop in use. `part` names it in the cache; every write reads all of them again. */
function useWholesaleRead<S extends z.ZodTypeAny>(part: string[], schema: S, read: (tenantId: string) => PromiseLike<{ data: unknown; error: Error | null }>, enabled = true, keep = false) {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: keyOf(tenantId, ...part),
        enabled: enabled && !!session && clientReady && !!tenantId,
        staleTime: 30_000,
        placeholderData: keep ? keepPreviousData : undefined,
        queryFn: async (): Promise<z.output<S>> => {
            if (!tenantId) throw new Error("No active tenant");
            const { data, error } = await read(tenantId);
            if (error) throw error;
            return schema.parse(data);
        },
    });
}

/** Every shop with how it stands, and the money owed over the last 70 days. */
export const useWholesaleHome = () => useWholesaleRead(["home"], homeSchema, (t) => supabase.rpc("wholesale_home", { p_tenant_id: t }));

/** One shop: every move of its account, what it holds, its own prices. */
export const useWholesaleAccount = (shopId: string | null) =>
    useWholesaleRead(["account", shopId ?? ""], accountSchema, (t) => supabase.rpc("wholesale_account", { p_tenant_id: t, p_shop_id: shopId ?? "", p_limit: ACCOUNT_MOVES }), !!shopId);
const ACCOUNT_MOVES = 1000;

/** The lists being prepared, on the road, and the last that arrived. */
export const useWholesaleLists = () => useWholesaleRead(["lists"], listsSchema, (t) => supabase.rpc("wholesale_lists", { p_tenant_id: t }));

/** One list or one receipt, as it was on its day. */
export const useWholesalePaper = (moveId: string) => useWholesaleRead(["paper", moveId], paperSchema, (t) => supabase.rpc("wholesale_paper", { p_tenant_id: t, p_move_id: moveId }));

/** What can be sold in dozens, with its prices. `withSales` also counts what each sold one by one in 60 days. */
export const useWholesaleGoods = (withSales = false) =>
    useWholesaleRead(["goods", withSales ? "sales" : "plain"], goodsSchema, (t) => supabase.rpc("wholesale_goods", { p_tenant_id: t, p_with_sales: withSales }));

/** Today's money from every side, and every open debt. */
export const useWholesaleMoney = () => useWholesaleRead(["money"], moneySchema, (t) => supabase.rpc("wholesale_money", { p_tenant_id: t }));

/** What the shops owe him, what he owes, his cash, and the money he is collecting now. */
export const useWholesaleSides = () => useWholesaleRead(["sides"], sidesSchema, (t) => supabase.rpc("wholesale_sides", { p_tenant_id: t }));

/** One bill of a supplier, with its goods and its payments. */
export const useWholesaleBill = (billId: string | null) =>
    useWholesaleRead(["bill", billId ?? ""], billSchema, (t) => supabase.rpc("wholesale_bill", { p_tenant_id: t, p_id: billId ?? "" }), !!billId);

/** Every open debt with the dollar of its day. */
export const useWholesaleMelt = () => useWholesaleRead(["melt"], meltSchema, (t) => supabase.rpc("wholesale_melt", { p_tenant_id: t }));

/** For new goods: which shops buy that kind, and the last ones that were told. While other goods are read it still holds the ones before (`isPlaceholderData`). */
export const useWholesaleFresh = (productIds: string[]) =>
    useWholesaleRead(["fresh", ...[...productIds].sort()], freshSchema, (t) => supabase.rpc("wholesale_fresh_open", { p_tenant_id: t, p_products: productIds }), true, true);

/** Wholesale between two days, for the Finances page. */
export const useWholesaleReport = (from: string, to: string) =>
    useWholesaleRead(["report", from, to], reportSchema, (t) => supabase.rpc("wholesale_report", { p_tenant_id: t, p_from: from, p_to: to }));

/**
 * Pressing a wholesale button. `press` runs one write, reads the pages again,
 * and says why when it was refused or failed; it gives null then, so the caller
 * only has to handle the good case. A second press while one runs does nothing.
 */
export function useWholesalePress() {
    const { tenantId } = useAuth();
    const { t } = useLanguage();
    const errorText = useErrorText();
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState(false);
    const running = useRef(false);
    const calls = useMemo(() => (tenantId ? wholesaleCalls(supabase, tenantId) : null), [tenantId]);

    const press = useCallback(async (write: (calls: WholesaleCalls) => Promise<Answer>): Promise<Done | null> => {
        if (!calls || running.current) return null;
        running.current = true;
        setBusy(true);
        try {
            const answer = await write(calls);
            // Goods left or came back, so the products and their stock page moved too.
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: keyOf(tenantId) }),
                ...["products", "stock-pulse", "stock-exits"].map((key) => queryClient.invalidateQueries({ queryKey: [key], refetchType: "none" })),
            ]);
            if (answer.ok) return answer;
            toast.warning(refusalText(answer, t, queryClient.getQueryData(keyOf(tenantId, "goods", "plain"))));
            return null;
        } catch (error) {
            toast.error(t("wholesale.failed"), errorText(error instanceof Error ? error.message : String(error)));
            return null;
        } finally {
            running.current = false;
            setBusy(false);
        }
    }, [calls, errorText, queryClient, t, tenantId]);

    return { press, busy };
}
