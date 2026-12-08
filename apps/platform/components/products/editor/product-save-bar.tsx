"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Circle } from "lucide-react";
import type { ProductEditorFormData, useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** Which plain name each changed field shows under in the bar; any other field is «خيارات أكثر». */
const FIELD_NAME: Partial<Record<keyof ProductEditorFormData, string>> = {
    image_url: "photo",
    name: "name",
    price: "price",
    stock_quantity: "stock",
    compare_at_price: "compareAt",
    cost: "cost",
    low_stock_threshold: "alert",
    storefront_stock: "storeShows",
    storefront_sold_out: "storeShows",
    is_visible: "visible",
    status: "visible",
    category_id: "category",
    short_description: "short",
    description: "description",
    feature_cards: "cards",
    variant_options: "sizes",
    variants: "sizes",
};

/** The changed fields as the merchant names them, each once, in the order they were found. */
export function changedNames(fields: readonly (keyof ProductEditorFormData)[]): string[] {
    return [...new Set(fields.map((f) => FIELD_NAME[f] ?? "more"))];
}

interface ProductSaveBarProps {
    editor: ReturnType<typeof useProductEditor>;
    mode: "create" | "edit";
    /** Quantity only counts for products the stock tracks. */
    hasStock: boolean;
}

const bar =
    "pointer-events-auto flex max-w-full items-center gap-4 rounded-2xl border border-white/10 bg-neutral-900 py-2 ps-5 pe-2 text-white shadow-[0_12px_40px_-12px_rgba(0,0,0,0.45)]";
const saveButton =
    "h-10 shrink-0 rounded-xl bg-[var(--nav-accent)] px-5 text-sm font-semibold text-[var(--nav-accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-60";

/**
 * One save for every field (round 3 rule): a dark bar at the bottom says what
 * changed, with «رجّعه» and «احفظ». A new product shows what it still needs
 * instead, with nothing red until a save is refused.
 */
export function ProductSaveBar({ editor, mode, hasStock }: ProductSaveBarProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { formData: f, saving } = editor;
    const save = () => void editor.save();
    const saveLabel = saving ? t("productEditor.bar.saving") : mode === "create" ? t("productEditor.bar.add") : t("productEditor.bar.save");

    let content: React.ReactNode = null;
    if (mode === "create") {
        const needs = [
            !f.is_supply && { key: "photo", done: !!f.image_url, required: false },
            { key: "name", done: !!f.name.trim(), required: true, focus: "product-name" },
            !f.is_supply && { key: "price", done: f.price > 0, required: true, focus: "product-price" },
            hasStock && { key: "stock", done: f.stock_quantity > 0, required: false, focus: "product-stock" },
        ].filter((n): n is { key: string; done: boolean; required: boolean; focus?: string } => !!n);
        const missing = needs.filter((n) => n.required && !n.done).length;
        const head = missing === 0 ? t("productEditor.bar.ready") : missing === 1 ? t("productEditor.bar.left") : t("productEditor.bar.needs");
        content = (
            <div key="create" className={bar}>
                <p dir={textDir} className="shrink-0 text-sm font-semibold">{head}</p>
                <ul className="flex min-w-0 items-center gap-1.5">
                    {needs.map((n) => (
                        <li key={n.key}>
                            <button
                                type="button"
                                onClick={() => n.focus && document.getElementById(n.focus)?.focus()}
                                className={cn(
                                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors",
                                    n.done ? "bg-white/10 text-white" : "text-white/70 hover:text-white",
                                    // Red only after a refused save, and only on what the save needs.
                                    !n.done && n.required && editor.refusal && "bg-rose-500/20 text-rose-200",
                                )}
                            >
                                {n.done ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-3 w-3" />}
                                <span dir={textDir}>{t(`productEditor.field.${n.key}`)}</span>
                            </button>
                        </li>
                    ))}
                </ul>
                <button type="button" onClick={save} disabled={saving} data-guide="product-save" className={saveButton}>
                    {saveLabel}
                </button>
            </div>
        );
    } else if (editor.isDirty) {
        const names = changedNames(editor.changedFields).map((k) => t(`productEditor.field.${k}`));
        content = (
            <div key="edit" className={bar}>
                <p dir={textDir} className="min-w-0 truncate text-left text-sm">
                    <span className="font-semibold">{t("productEditor.bar.changed", { count: names.length })}</span>{" "}
                    <span className="text-white/70">{names.join(textDir === "rtl" ? "، " : ", ")}</span>
                </p>
                <button
                    type="button"
                    onClick={editor.discard}
                    disabled={saving}
                    className="h-10 shrink-0 rounded-xl px-4 text-sm font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                >
                    {t("productEditor.bar.undo")}
                </button>
                <button type="button" onClick={save} disabled={saving} data-guide="product-save" className={saveButton}>
                    {saveLabel}
                </button>
            </div>
        );
    }

    return (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
            <AnimatePresence>
                {content && (
                    <motion.div
                        key={mode}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 16 }}
                        transition={{ duration: 0.18 }}
                        className="flex max-w-[min(820px,100%)] justify-center"
                    >
                        {content}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
