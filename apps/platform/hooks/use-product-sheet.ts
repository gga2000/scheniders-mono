"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-language";
import { refreshPriceStories } from "@/hooks/use-cost-rises";
import { productKeys, refreshProductRows } from "@/hooks/use-products-query";
import { toast } from "@/hooks/use-toast";
import { productWriteErrorKey } from "@/lib/product-write-error";
import { changeCount, missingPrices, rebase, SHEET_LIMIT, sheetRows, undoRows, type SheetEdits, type SheetRow } from "@/lib/products/sheet-model";
import { productRepository } from "@/lib/repositories/product-repository";
import type { Product } from "@/lib/supabase";
import { useProductSheetStore } from "@/store/use-product-sheet-store";

const NONE: SheetEdits = {};

/** What Postgres says when a cell was changed by someone else meanwhile, with the product's id. */
function changedElsewhere(err: unknown): string | null {
    if (typeof err !== "object" || err === null) return null;
    const { code, details } = err as { code?: unknown; details?: unknown };
    return code === "40001" && typeof details === "string" ? details : null;
}

/** «جدول تعديل»: what was typed so far, and saving it all in one go with undo. */
export function useProductSheet() {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const client = useQueryClient();
    const edits = useProductSheetStore((s) => (s.tenantId === tenantId ? s.edits : NONE));
    const setEdits = useProductSheetStore((s) => s.setEdits);
    const saving = useProductSheetStore((s) => s.saving);
    const setSaving = useProductSheetStore((s) => s.setSaving);
    const count = changeCount(edits);

    const write = async (rows: readonly SheetRow[], reason: string) => {
        if (!tenantId) return;
        try {
            await productRepository.saveSheet(tenantId, rows, reason);
        } finally {
            await Promise.all([refreshProductRows(client, tenantId, rows.map((r) => r.id)), refreshPriceStories(client, tenantId)]);
        }
    };

    const undo = async (rows: readonly SheetRow[]) => {
        try {
            await write(undoRows(rows), "Products sheet undone");
            toast.success(t("sheet.undone"));
        } catch (err) {
            toast.error(t(changedElsewhere(err) ? "sheet.undoLate" : productWriteErrorKey(err)));
        }
    };

    const save = async () => {
        const rows = sheetRows(edits);
        if (rows.length === 0 || saving) return;
        if (rows.length > SHEET_LIMIT) {
            toast.error(t("sheet.tooMany", { limit: SHEET_LIMIT }));
            return;
        }
        setSaving(true);
        try {
            await write(rows, "Products sheet");
            setEdits(tenantId, NONE);
            toast({
                title: t("sheet.saved", { count }),
                variant: "success",
                duration: 10000,
                action: { label: t("products.bulk.undo"), onClick: () => void undo(rows) },
            });
        } catch (err) {
            const stale = changedElsewhere(err);
            if (!stale) {
                toast.error(t(productWriteErrorKey(err)));
                return;
            }
            // The typed values stay, now over what the other person saved, so the merchant sees both before saving again.
            const fresh = client.getQueryData<Product[]>(productKeys.list(tenantId)) ?? [];
            setEdits(tenantId, rebase(edits, fresh));
            toast.error(t("sheet.stale", { name: fresh.find((p) => p.id === stale)?.name ?? "" }));
        } finally {
            setSaving(false);
        }
    };

    return {
        edits,
        count,
        saving,
        /** Prices left empty: the save waits for them. */
        missing: missingPrices(edits),
        change: (next: SheetEdits) => setEdits(tenantId, next),
        discard: () => setEdits(tenantId, NONE),
        save,
    };
}
