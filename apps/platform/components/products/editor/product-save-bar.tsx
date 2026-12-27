"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleCheck, CircleHelp, Circle, Plus } from "lucide-react";
import type { useProductEditor } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { useSaveState } from "./use-save-state";
import { SAVE_BAR, SAVE_BAR_QUIET, SAVE_BAR_SAVE } from "./save-bar-look";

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

/**
 * One save for every field (round 3 rule): a dark bar at the bottom says what
 * changed, with «رجّعه» and «احفظ». A new product shows what it still needs
 * instead, with nothing red until a save is refused.
 */
export function ProductSaveBar({ editor, mode, hasStock, priceToCheck = false, photosChanged = 0, specsChanged = 0, photosSaving = false, onSave: save, onDiscard, onSaveNext, withCategory = false, onJump }: ProductSaveBarProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { saving, saveLabel, needs, missing, noPhoto, head, added, changes, changed } = useSaveState({ editor, mode, hasStock, priceToCheck, photosChanged, specsChanged, photosSaving, withCategory });

    let content: React.ReactNode = null;
    // Said once by a screen reader when it changes: the bar itself comes and goes, so it cannot be the live region.
    let status = "";
    if (mode === "create") {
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
                    <p dir={textDir} className={cn("shrink-0 text-sm font-semibold", missing === 0 && noPhoto && "text-amber-300")}>{head}</p>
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
        const comma = textDir === "rtl" ? "، " : ", ";
        status = `${t("productEditor.bar.changed", { count: changed })} ${changes.map((c) => c.name).join(comma)}`;
        content = (
            <div key="edit" className={SAVE_BAR}>
                <p dir={textDir} className="min-w-0 truncate text-left text-sm">
                    <span className="font-semibold">{t("productEditor.bar.changed", { count: changed })}</span>{" "}
                    {/* Each name is a way back to what changed. */}
                    {changes.map(({ key, name }, i) => (
                        <span key={key} className="text-white/70">
                            {i > 0 && comma}
                            {onJump ? (
                                <button type="button" onClick={() => onJump(key)} className="rounded underline decoration-white/30 underline-offset-4 hover:text-white hover:decoration-white">
                                    {name}
                                </button>
                            ) : (
                                name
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
