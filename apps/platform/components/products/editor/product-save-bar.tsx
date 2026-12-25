"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleCheck, CircleHelp, Circle, Plus } from "lucide-react";
import type { ProductEditorFormData, useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** Which plain name each changed field shows under in the bar; any other field is «خيارات أكثر». */
const FIELD_NAME: Partial<Record<keyof ProductEditorFormData, string>> = {
    image_url: "photo",
    clip: "clip",
    name: "name",
    price: "price",
    stock_quantity: "stock",
    compare_at_price: "compareAt",
    cost: "cost",
    floor_price: "floor",
    low_stock_threshold: "alert",
    storefront_stock: "storeShows",
    storefront_sold_out: "storeShows",
    is_visible: "visible",
    status: "visible",
    category_id: "category",
    short_description: "short",
    description: "description",
    feature_cards: "cards",
    part_values: "parts",
    dimensions_width: "size",
    dimensions_depth: "size",
    dimensions_height: "size",
    variant_options: "sizes",
    variants: "sizes",
    track_serials: "serials",
    check_by: "pieceCheck",
};

/** The changed fields as the merchant names them, each once, in the order they were found. */
export function changedNames(fields: readonly (keyof ProductEditorFormData)[]): string[] {
    return [...new Set(fields.map((f) => FIELD_NAME[f] ?? "more"))];
}

/** One thing a new product shows in the bar; a click lands in its field. */
interface Need {
    key: string;
    done: boolean;
    required: boolean;
    focus: string;
    /** Open it instead of focusing it (the photo's drop zone opens the file picker). */
    click?: boolean;
}

interface ProductSaveBarProps {
    editor: ReturnType<typeof useProductEditor>;
    mode: "create" | "edit";
    /** Quantity only counts for products the stock tracks. */
    hasStock: boolean;
    /** The price is under 1,000 and not confirmed: its chip asks, and the line says to check it. */
    priceToCheck?: boolean;
    /** Gallery photo changes waiting for «احفظ» (added, taken out, moved, described). */
    photosChanged?: number;
    /** Spec changes waiting for «احفظ». */
    specsChanged?: number;
    /** The photos and specs are going up after the product saved: the bar still says it is saving. */
    photosSaving?: boolean;
    /** Saves the product, then what waits beside it (the photos). */
    onSave: () => void;
    /** Puts every change back, removed photos too. */
    onDiscard: () => void;
    /** New product only: saves it and opens an empty form for the next one. */
    onSaveNext?: () => void;
    /** New product: the category chip beside the name is on the page (the setup guide hides it). */
    withCategory?: boolean;
    /** Edit only: a changed thing's name in the bar takes you to it. */
    onJump?: (key: string) => void;
}

/** The dark bar at the bottom that holds unsaved changes; «جدول تعديل» uses the same one. */
export const SAVE_BAR =
    // Dark mode: a step lighter than the cards with a clear edge, so the bar stands off the page (it matched the cards).
    "pointer-events-auto flex max-w-full items-center gap-4 rounded-2xl border border-white/10 bg-neutral-900 py-2 dark:border-white/30 dark:bg-[#3d3d3d] ps-5 pe-2 text-white shadow-[0_12px_40px_-12px_rgba(0,0,0,0.45)] dark:shadow-[0_12px_40px_-8px_rgba(0,0,0,0.9)]";
export const SAVE_BAR_QUIET =
    "h-10 shrink-0 rounded-xl px-4 text-sm font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-60";
export const SAVE_BAR_SAVE =
    "h-10 shrink-0 rounded-xl bg-[var(--nav-accent)] px-5 text-sm font-semibold text-[var(--nav-accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-60";

/**
 * One save for every field (round 3 rule): a dark bar at the bottom says what
 * changed, with «رجّعه» and «احفظ». A new product shows what it still needs
 * instead, with nothing red until a save is refused.
 */
export function ProductSaveBar({ editor, mode, hasStock, priceToCheck = false, photosChanged = 0, specsChanged = 0, photosSaving = false, onSave: save, onDiscard, onSaveNext, withCategory = false, onJump }: ProductSaveBarProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { formData: f } = editor;
    const saving = editor.saving || photosSaving;
    const saveLabel = saving ? t("productEditor.bar.saving") : mode === "create" ? t("productEditor.bar.add") : t("productEditor.bar.save");

    let content: React.ReactNode = null;
    // Said once by a screen reader when it changes: the bar itself comes and goes, so it cannot be the live region.
    let status = "";
    if (mode === "create") {
        const all: (Need | false)[] = [
            // The photo's target is its drop zone: a click there opens the file picker, a focus alone did nothing.
            !f.is_supply && { key: "photo", done: !!f.image_url, required: false, focus: "product-photo", click: true },
            { key: "name", done: !!f.name.trim(), required: true, focus: "product-name" },
            // Optional like the photo: a plus until picked, and a click opens its list.
            withCategory && !f.is_supply && { key: "category", done: !!f.category_id, required: false, focus: "product-category", click: true },
            !f.is_supply && { key: "price", done: f.price > 0, required: true, focus: "product-price" },
            hasStock && { key: "stock", done: f.stock_quantity > 0, required: false, focus: "product-stock" },
        ];
        const needs = all.filter((n): n is Need => !!n);
        const missing = needs.filter((n) => n.required && !n.done).length;
        // Ready: say where it goes, since «ضيف المنتج» puts a shown product on the store at once.
        const live = f.status === "active" && f.is_visible;
        const head =
            missing === 0
                ? t(
                      priceToCheck
                          ? "productEditor.bar.checkPrice"
                          : live && !f.is_supply && !f.image_url
                            ? "productEditor.bar.readyNoPhoto"
                            : live
                              ? "productEditor.bar.readyLive"
                              : "productEditor.bar.ready",
                  )
                : missing === 1
                  ? t("productEditor.bar.left")
                  : t("productEditor.bar.needs");
        // Right after «ضيف وواحد ثاني», until a new name is typed: what was added, and a way to it.
        const added = editor.lastAdded && !f.name.trim() ? editor.lastAdded : null;
        status = added ? `${t("productEditor.addedNext", { name: added.name })}` : head;
        content = (
            // One width in every state: the two buttons never move under the cursor between products.
            <div key="create" className={cn(SAVE_BAR, "w-full")}>
                {added ? (
                    <p dir={textDir} className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                        <CircleCheck aria-hidden className="h-4 w-4 shrink-0 text-emerald-400" />
                        <span className="min-w-0 truncate font-semibold">{t("productEditor.added", { name: added.name })}</span>
                        {added.count > 1 && <span className="shrink-0 text-white/60">{t("productEditor.addedCount", { count: added.count })}</span>}
                        <Link href={`/products/${added.id}/edit`} className="shrink-0 font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">
                            {t("productEditor.openAdded")}
                        </Link>
                    </p>
                ) : (
                    // Amber when it is about to go on the store without a photo: allowed, but worth a look.
                    <p dir={textDir} className={cn("shrink-0 text-sm font-semibold", missing === 0 && live && !f.is_supply && !f.image_url && "text-amber-300")}>{head}</p>
                )}
                <ul hidden={!!added} className="flex min-w-0 flex-1 items-center gap-1.5">
                    {/* Ready, the ticks have said their part: only what is still open (the photo, a category,
                        a price to check) stays, so a long ready line never runs into the buttons. */}
                    {(missing === 0 ? needs.filter((n) => !n.done || (n.key === "price" && priceToCheck)) : needs).map((n) => (
                        <li key={n.key}>
                            <button
                                type="button"
                                onClick={() => {
                                    const el = document.getElementById(n.focus);
                                    if (n.click) el?.click();
                                    else el?.focus();
                                }}
                                className={cn(
                                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors",
                                    n.done ? "bg-white/10 text-white" : n.required ? "text-white/80 hover:text-white" : "text-white/55 hover:text-white",
                                    // Red only after a refused save, and only on what the save needs.
                                    !n.done && n.required && editor.refusal && "bg-rose-500/20 text-rose-200",
                                    n.key === "price" && n.done && priceToCheck && "bg-amber-400/20 text-amber-100",
                                )}
                            >
                                {/* What the save needs is a ring to fill; what it can do without is a plus; a price to check asks. */}
                                {n.key === "price" && n.done && priceToCheck ? (
                                    <CircleHelp className="h-3.5 w-3.5" />
                                ) : n.done ? (
                                    <Check className="h-3.5 w-3.5" />
                                ) : n.required ? (
                                    <Circle className="h-3 w-3" />
                                ) : (
                                    <Plus className="h-3.5 w-3.5" />
                                )}
                                <span dir={textDir}>{t(`productEditor.field.${n.key}`)}</span>
                                {/* The icons are hidden from a screen reader: it hears the state in words. */}
                                <span className="sr-only">
                                    {n.key === "price" && n.done && priceToCheck
                                        ? t("productEditor.bar.checkPrice")
                                        : n.done
                                          ? t("productEditor.bar.done")
                                          : n.required
                                            ? t("productEditor.bar.missing")
                                            : t("productEditor.price.optional")}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
                {onSaveNext && (
                    // A button that looks like one in every state (plain text read as a caption beside «ضيف المنتج»).
                    <button type="button" onClick={onSaveNext} disabled={saving} className={cn(SAVE_BAR_QUIET, "bg-white/10 inset-ring-1 inset-ring-white/20 hover:bg-white/15")}>
                        {t("productEditor.bar.addNext")}
                    </button>
                )}
                <button type="button" onClick={save} disabled={saving} data-guide="product-save" className={SAVE_BAR_SAVE}>
                    {saveLabel}
                </button>
            </div>
        );
    } else if (editor.isDirty || photosChanged > 0 || specsChanged > 0) {
        // With the small photos changed too, the main photo goes under the one word «الصور».
        const fields = photosChanged > 0 ? [...new Set([...changedNames(editor.changedFields).map((k) => (k === "photo" ? "photos" : k)), "photos"])] : changedNames(editor.changedFields);
        const keys = specsChanged > 0 ? [...fields, "specs"] : fields;
        const names = keys.map((k) => t(`productEditor.field.${k}`));
        const comma = textDir === "rtl" ? "، " : ", ";
        // Each photo and spec change counts on its own: «الصور» can stand for a new photo and a swap.
        const changed = names.length + Math.max(0, photosChanged - 1) + Math.max(0, specsChanged - 1);
        status = `${t("productEditor.bar.changed", { count: changed })} ${names.join(comma)}`;
        content = (
            <div key="edit" className={SAVE_BAR}>
                <p dir={textDir} className="min-w-0 truncate text-left text-sm">
                    <span className="font-semibold">{t("productEditor.bar.changed", { count: changed })}</span>{" "}
                    {/* Each name is a way back to what changed. */}
                    {keys.map((k, i) => (
                        <span key={k} className="text-white/70">
                            {i > 0 && comma}
                            {onJump ? (
                                <button type="button" onClick={() => onJump(k)} className="rounded underline decoration-white/30 underline-offset-4 hover:text-white hover:decoration-white">
                                    {names[i]}
                                </button>
                            ) : (
                                names[i]
                            )}
                        </span>
                    ))}
                </p>
                <button type="button" onClick={onDiscard} disabled={saving} className={SAVE_BAR_QUIET}>
                    {changed > 1 ? t("productEditor.bar.undoAll") : t("productEditor.bar.undo")}
                </button>
                <button type="button" onClick={save} disabled={saving} data-guide="product-save" className={SAVE_BAR_SAVE}>
                    {saveLabel}
                </button>
            </div>
        );
    }

    // Sticky at the end of the page's own column, not fixed to the window: it centres on the page, not
    // on page plus app menu, and at the very end it sits under the last card instead of over it.
    return (
        <div className="pointer-events-none sticky bottom-5 z-40 mt-6 flex justify-center">
            <p role="status" className="sr-only">{status}</p>
            <AnimatePresence>
                {content && (
                    <motion.div
                        key={mode}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 16 }}
                        transition={{ duration: 0.18 }}
                        // A new product's bar keeps one width (its buttons stay put); the edit bar fits what it says.
                        className={cn("flex justify-center", mode === "create" ? "w-[min(880px,100%)]" : "max-w-[min(820px,100%)]")}
                    >
                        {content}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
