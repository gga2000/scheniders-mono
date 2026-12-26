"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { DEFAULT_TRANSITION } from "@scheniders/ui/motion";
import { DOCK_GOLD, DOCK_QUIET, goldStyle, PhoneDock } from "@/components/mobile/shell/phone-dock";
import { useSaveState } from "@/components/products/editor/use-save-state";
import type { ProductEditorPageModel } from "@/components/products/editor/use-product-editor-page";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** The bottom of the page: a new product's gold button is always there, a saved one's comes up once something changed. */
export function ProductDock({ p, onSave }: { p: ProductEditorPageModel; onSave: (next?: boolean) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const { mode, editor, guideFocus, unsaved } = p;
    const { saving, saveLabel, needs, missing, head, added, changes, changed } = useSaveState({
        editor, mode, hasStock: p.hasStock, priceToCheck: p.priceToCheck, photosChanged: p.photos.count, specsChanged: p.specs.count, photosSaving: p.sendingHeld, withCategory: !guideFocus,
    });
    const comma = dir === "rtl" ? "، " : ", ";
    const isNew = mode === "create";
    const waits = needs.filter((need) => need.required && !need.done).map((need) => t(`productEditor.field.${need.key}`)).join(comma);

    const line = !isNew ? (
        <><b className="font-extrabold text-white">{t("productEditor.bar.changed", { count: changed })}</b> {changes.map((change) => change.name).join(comma)}</>
    ) : added ? (
        <><Check className="me-1.5 inline h-[18px] w-[18px] text-[#ffd29a]" aria-hidden="true" /><b className="font-extrabold text-white">{t("productEditor.added", { name: added.name })}</b></>
    ) : missing > 0 ? <><b className="font-extrabold text-white">{head}:</b> {waits}</> : head;

    return (
        <AnimatePresence initial={false}>
            {(isNew || unsaved || saving) && (
                <motion.div key="dock" className="fixed inset-x-0 bottom-0 z-40" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={DEFAULT_TRANSITION}>
                    <PhoneDock dir={dir} data-testid="phone-product-dock" className="ring-1 ring-white/10">
                        <div className="flex min-h-9 items-center gap-3 px-1.5 pb-2.5">
                            <p role="status" className="line-clamp-2 min-w-0 flex-1 text-[15px] font-medium leading-snug text-white/75">{line}</p>
                            {isNew && added && <button type="button" onClick={() => router.push(`/products/${added.id}/edit`)} className="min-h-11 shrink-0 rounded-full bg-white/12 px-4 text-[15px] font-bold text-white">{t("productEditor.openAdded")}</button>}
                        </div>
                        <div className="flex gap-2">
                            {isNew ? !guideFocus && (
                                <button type="button" onClick={() => onSave(true)} disabled={saving} className={cn(DOCK_QUIET, "min-h-[62px] rounded-[22px]")}>{t("productEditor.bar.addNext")}</button>
                            ) : (
                                <button type="button" onClick={p.discardAll} disabled={saving} className={cn(DOCK_QUIET, "min-h-[62px] flex-none rounded-[22px] px-5")}>{t(changed > 1 ? "productEditor.bar.undoAll" : "productEditor.bar.undo")}</button>
                            )}
                            <button type="button" onClick={() => onSave()} disabled={saving} aria-busy={saving} data-guide="product-save" className={DOCK_GOLD} style={goldStyle}>
                                {saving && <Loader2 className="animate-spin" aria-hidden="true" />}{saveLabel}
                            </button>
                        </div>
                    </PhoneDock>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
