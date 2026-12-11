"use client";

import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { attributeValueKeys, saveProductAttributeValues, useProductAttributeValuesQuery } from "@/hooks/use-product-attribute-values";
import { attributeKeys } from "@/hooks/use-product-attributes-query";

/** What the specs part reads and calls: every change waits here until the product saves. */
export interface SpecChanges {
    /** Each spec as it will be after «احفظ»: the saved value with the held change on top. */
    values: Record<string, unknown>;
    set: (defId: string, value: unknown) => void;
    /** Takes the spec off the product. */
    unset: (defId: string) => void;
}

/**
 * Specs follow the save bar like every other field (round 3 rule: one save for
 * everything). They used to write on every tap under the product's id, so a
 * new product could not have any until its first save: every perfume added
 * with «ضيف وواحد ثاني» needed a second visit for its scent family and season.
 */
export function useSpecChanges(productId?: string) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const { data: rows } = useProductAttributeValuesQuery(productId);
    const saved = useMemo<Record<string, unknown>>(() => Object.fromEntries((rows ?? []).map((r) => [r.attribute_def_id, r.value])), [rows]);
    // One held change per spec: a value to write, or null to take it off.
    const [held, setHeld] = useState<Record<string, unknown>>({});

    const put = useCallback(
        (defId: string, value: unknown) =>
            setHeld((prev) => {
                const next = { ...prev };
                // Back to what is saved is no change: nothing waits in the bar for it.
                if (JSON.stringify(value) === JSON.stringify(saved[defId] ?? null)) delete next[defId];
                else next[defId] = value;
                return next;
            }),
        [saved],
    );
    const set = useCallback((defId: string, value: unknown) => put(defId, value), [put]);
    const unset = useCallback((defId: string) => put(defId, null), [put]);

    const values = useMemo(() => {
        const out = { ...saved };
        for (const [defId, value] of Object.entries(held)) {
            if (value === null) delete out[defId];
            else out[defId] = value;
        }
        return out;
    }, [saved, held]);

    const count = Object.keys(held).length;
    const clear = useCallback(() => setHeld({}), []);

    /**
     * Runs after the product saved. `createdId` is a product «احفظ» just made. What fails stays held
     * for the next «احفظ»; what the merchant changes while this runs waits for the next one too.
     */
    const apply = useCallback(
        async (createdId?: string): Promise<boolean> => {
            const id = createdId ?? productId;
            if (!id || !tenantId || count === 0) return true;
            const sent = held;
            try {
                await saveProductAttributeValues(id, tenantId, sent);
            } catch (err) {
                console.error("[product-specs] not saved", err);
                toast.error(t(createdId ? "productEditor.specs.notAdded" : "productEditor.specs.notSaved"));
                return false;
            }
            // The part shows the saved values from the database before the held ones let go.
            await queryClient.invalidateQueries({ queryKey: attributeValueKeys.forProduct(id) });
            void queryClient.invalidateQueries({ queryKey: attributeKeys.usage() });
            setHeld((prev) => {
                const rest = { ...prev };
                for (const defId of Object.keys(sent)) if (rest[defId] === sent[defId]) delete rest[defId];
                return rest;
            });
            return true;
        },
        [productId, tenantId, count, held, queryClient, t],
    );

    const changes: SpecChanges = { values, set, unset };
    return { count, changes, clear, apply };
}
