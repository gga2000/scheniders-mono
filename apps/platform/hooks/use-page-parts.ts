"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BUILT_IN_ID_PREFIX, PAGE_PART_COLUMNS, changedRows, parsePageParts, withBuiltIns, type PagePart, type PartsChange, type ProductAttributeDef } from "@scheniders/shared";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { CACHE_PRESETS } from "@/lib/query-config";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { attributeKeys } from "@/hooks/use-product-attributes-query";

export const pagePartKeys = {
    list: (tenantId: string | null) => ["product-page-parts", tenantId] as const,
    save: ["product-page-parts", "save"] as const,
    fieldScope: ["product-attributes", "scope"] as const,
};

/**
 * The shop's product page parts. Filtered on the tenant: the storefront read
 * policy lets any signed-in user read every active shop's list.
 */
async function fetchPageParts(tenantId: string): Promise<PagePart[]> {
    const { data, error } = await supabase
        .from("product_page_parts")
        .select(PAGE_PART_COLUMNS)
        .eq("tenant_id", tenantId)
        .order("position", { ascending: true });
    if (error) throw error;
    return parsePageParts(data ?? []);
}

/** The shop's whole list, removed parts too; built-ins it has no row for count as there, for every product. */
export function usePageParts() {
    const { session, clientReady, tenantId } = useAuth();
    const query = useQuery({
        queryKey: pagePartKeys.list(tenantId),
        queryFn: () => {
            if (!tenantId) throw new Error("page parts requested without a tenant");
            return fetchPageParts(tenantId);
        },
        enabled: !!session && clientReady && !!tenantId,
        staleTime: CACHE_PRESETS.STANDARD.staleTime,
        gcTime: CACHE_PRESETS.STANDARD.gcTime,
        // The list is edited on its own page, often in another tab: coming back reads it again.
        refetchOnWindowFocus: "always",
        select: withBuiltIns,
    });
    return { parts: query.data, isLoading: query.isLoading };
}

/** A part the owner adds gets its id here, so its content can be keyed before the list is written. */
export const newPartId = () => crypto.randomUUID();

/**
 * Applies one change to the shop's list: on the list read fresh at the
 * moment of writing (another tab or a teammate may have changed it), and
 * writes only the rows it touched. The screen shows the change at once and
 * goes back if the write is refused. One write at a time, in order.
 */
export function useSavePageParts() {
    const { tenantId } = useAuth();
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const key = pagePartKeys.list(tenantId);
    const mutation = useMutation({
        mutationKey: pagePartKeys.save,
        scope: { id: "product-page-parts" },
        mutationFn: async (change: PartsChange): Promise<PagePart[]> => {
            if (!tenantId) throw new Error("No tenant in session");
            const fresh = withBuiltIns(await fetchPageParts(tenantId));
            const next = change(fresh);
            const changed = changedRows(fresh, next);
            // Once the shop writes any row, its built-ins get rows too, so the
            // order it sees is the order kept (a built-in with no row goes last).
            const standIns = changed.length > 0 ? next.flatMap((p, position) => (p.id.startsWith(BUILT_IN_ID_PREFIX) && !changed.some((c) => c.id === p.id) ? [{ ...p, position }] : [])) : [];
            const rows = [...changed, ...standIns].map((p) => ({
                // A built-in the shop had no row for gets its row now.
                id: p.id.startsWith(BUILT_IN_ID_PREFIX) ? crypto.randomUUID() : p.id,
                tenant_id: tenantId,
                kind: p.kind,
                name: p.name,
                body: p.body,
                category_ids: p.category_ids,
                hidden_category_ids: p.category_ids === null ? p.hidden_category_ids : [],
                position: p.position,
                removed_at: p.removed_at,
            }));
            if (rows.length > 0) {
                const { data, error } = await supabase.from("product_page_parts").upsert(rows, { onConflict: "id" }).select("id");
                if (error) throw error;
                // RLS drops a refused write to fewer rows, not an error.
                if ((data?.length ?? 0) !== rows.length) throw new Error("page parts not saved: no permission");
            }
            return fetchPageParts(tenantId);
        },
        onMutate: async (change) => {
            await queryClient.cancelQueries({ queryKey: key });
            const before = queryClient.getQueryData<PagePart[]>(key);
            queryClient.setQueryData<PagePart[]>(key, change(withBuiltIns(before ?? [])).map((p, position) => ({ ...p, position })));
            return { before };
        },
        onError: (_err, _change, context) => {
            queryClient.setQueryData(key, context?.before);
            void queryClient.invalidateQueries({ queryKey: key });
            toast.error(t("pageParts.saveFailed"));
        },
        // While more changes wait their turn, the screen keeps showing them; the last write's list is the one kept.
        onSuccess: (saved) => {
            if (queryClient.isMutating({ mutationKey: pagePartKeys.save }) <= 1) queryClient.setQueryData(key, saved);
        },
    });
    return { save: mutation.mutateAsync, saving: mutation.isPending };
}

/**
 * Sets which categories a spec field is for; null = every product. The chip
 * shows the change at once (the picker stays open for the next tick, which
 * builds on this one), writes go one at a time, and a refused write goes back.
 */
export function useSaveFieldScope() {
    const { tenantId } = useAuth();
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const key = attributeKeys.defs(tenantId);
    return useMutation({
        mutationKey: pagePartKeys.fieldScope,
        scope: { id: "spec-field-scope" },
        mutationFn: async ({ id, categoryIds }: { id: string; categoryIds: string[] | null }) => {
            const { data, error } = await supabase
                .from("product_attribute_defs")
                .update({ category_ids: categoryIds })
                .eq("id", id)
                .select("id");
            if (error) throw error;
            if (!data || data.length === 0) throw new Error("spec field scope not saved: no permission");
        },
        onMutate: async ({ id, categoryIds }) => {
            await queryClient.cancelQueries({ queryKey: key });
            const before = queryClient.getQueryData<ProductAttributeDef[]>(key);
            queryClient.setQueryData<ProductAttributeDef[]>(key, (defs) => defs?.map((d) => (d.id === id ? { ...d, category_ids: categoryIds } : d)));
            return { before };
        },
        onError: (_err, _vars, context) => {
            queryClient.setQueryData(key, context?.before);
            toast.error(t("pageParts.saveFailed"));
        },
        onSettled: () => {
            if (queryClient.isMutating({ mutationKey: pagePartKeys.fieldScope }) <= 1) void queryClient.invalidateQueries({ queryKey: attributeKeys.all });
        },
    }).mutate;
}
