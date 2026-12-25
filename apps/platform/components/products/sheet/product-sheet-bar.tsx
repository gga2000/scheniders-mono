"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SAVE_BAR, SAVE_BAR_QUIET, SAVE_BAR_SAVE } from "@/components/products/editor/product-save-bar";
import { useLanguage } from "@/hooks/use-language";
import { useProductSheet } from "@/hooks/use-product-sheet";

/** What was typed in the sheet and waits: how many changes, undo them all, or save them all together. */
export function ProductSheetBar() {
    const { t } = useLanguage();
    const { count, missing, saving, discard, save } = useProductSheet();
    // Closing the tab would lose what was typed: the browser asks first.
    useEffect(() => {
        if (count === 0) return;
        const ask = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener("beforeunload", ask);
        return () => window.removeEventListener("beforeunload", ask);
    }, [count]);

    return (
        <div className="pointer-events-none sticky bottom-5 z-40 flex justify-center">
            <AnimatePresence>
                {count > 0 && (
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.18 }}>
                        <div className={SAVE_BAR} data-testid="product-sheet-bar">
                            <p className="min-w-0 truncate text-left text-sm font-semibold" role="status" dir="auto">
                                {missing.length > 0 ? t("sheet.needPrice", { count: missing.length }) : t("sheet.changes", { count })}
                            </p>
                            <button type="button" className={SAVE_BAR_QUIET} disabled={saving} onClick={discard}>
                                {t("sheet.discard")}
                            </button>
                            <button type="button" className={SAVE_BAR_SAVE} disabled={saving || missing.length > 0} onClick={() => void save()} data-testid="product-sheet-save">
                                {saving ? t("productEditor.bar.saving") : t("sheet.save")}
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
