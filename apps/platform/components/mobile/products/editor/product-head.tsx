"use client";

import { Archive, ArchiveRestore, ChartNoAxesColumn, Copy, ExternalLink, Eye, EyeOff, Lock, MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { INK_ROUND, InkHead, usePastName } from "@/components/mobile/shell/ink-head";
import type { ProductEditorPageModel } from "@/components/products/editor/use-product-editor-page";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** How far the page scrolls before the name on the ink is gone, and stands up here. */
const NAME_GONE = 330;

/** Over the product: the way back, which asks when something waits, whether the store shows it, and the rare actions. */
export function ProductHead({ p }: { p: ProductEditorPageModel }) {
    const { t } = useLanguage();
    const router = useRouter();
    const { mode, formData, readOnly, unsaved, archived, shownInStore, editor, storeUrl, productId } = p;
    const past = usePastName(NAME_GONE);
    const [menu, setMenu] = useState(false);
    /** Where the merchant was going when something was not saved yet. */
    const [leaving, setLeaving] = useState<(() => void) | null>(null);

    const goBack = () => {
        // Back to the list as it was left (search and filters live in its URL).
        if (window.history.length > 1) router.back();
        else router.push("/products");
    };
    const leave = (go: () => void) => (unsaved ? setLeaving(() => go) : go());
    const pick = (run: () => void) => () => {
        setMenu(false);
        run();
    };
    const title = mode === "create" ? t(formData.is_supply ? "products.ed.supply" : "products.ed.newProduct") : past ? formData.name : null;

    return (
        <InkHead
            title={title}
            name={formData.name || t("products.ed.untitled")}
            onBack={() => leave(goBack)}
            tools={(
                <>
                {!formData.is_supply && (archived ? (
                    <span className="flex h-11 items-center gap-2 rounded-full bg-white/12 px-4 text-[15px] font-bold"><Archive className="h-[18px] w-[18px]" aria-hidden="true" />{t("products.ed.status.archived")}</span>
                ) : (
                    <button
                        type="button"
                        id="product-visible"
                        aria-pressed={shownInStore}
                        disabled={readOnly}
                        onClick={() => p.setShownInStore(!shownInStore)}
                        className={cn("flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-bold active:scale-[0.97] [&_svg]:h-[18px] [&_svg]:w-[18px]", shownInStore ? "bg-white text-[#1d1715]" : "bg-white/12 text-white/80")}
                    >
                        {shownInStore ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                        {t(shownInStore ? "phone.product.shown" : "phone.product.hidden")}
                    </button>
                ))}
                {mode === "edit" && <button type="button" onClick={() => setMenu(true)} aria-label={t("products.ed.menu")} className={INK_ROUND}><MoreHorizontal aria-hidden="true" /></button>}
                </>
            )}
        >
            {readOnly && (
                <p className="flex items-center gap-2 px-4 pb-3 text-[14px] font-medium text-white/75"><Lock className="h-4 w-4 shrink-0" aria-hidden="true" />{t("products.ed.readOnly")}</p>
            )}

            <PhoneActionSheet open={menu} onClose={() => setMenu(false)} title={t("products.ed.menu")}>
                {storeUrl && <PhoneActionRow icon={<ExternalLink />} label={t("products.ed.openInStore")} onClick={pick(() => window.open(storeUrl, "_blank", "noopener"))} />}
                {productId && !formData.is_supply && <PhoneActionRow icon={<ChartNoAxesColumn />} label={t("productReport.title")} onClick={pick(() => leave(() => router.push(`/products/${productId}/report`)))} />}
                {!readOnly && <PhoneActionRow icon={<Copy />} label={t("products.ed.duplicate")} onClick={pick(editor.duplicateProduct)} />}
                {!readOnly && (archived ? (
                    <PhoneActionRow icon={<ArchiveRestore />} label={t("products.actions.restore")} onClick={pick(() => p.updateField("status", "active"))} />
                ) : (
                    <PhoneActionRow icon={<Archive />} label={t("products.actions.archive")} danger onClick={pick(() => p.updateField("status", "archived"))} />
                ))}
            </PhoneActionSheet>

            <PhoneActionSheet open={leaving !== null} onClose={() => setLeaving(null)} title={t("productEditor.leave.title")} data-testid="phone-product-leave">
                <p className="px-2.5 pb-4 text-[16px] leading-relaxed text-[var(--foreground-muted)]">{t("phone.product.leaveBody")}</p>
                <div className="flex gap-2">
                    <button type="button" onClick={() => { setLeaving(null); leaving?.(); }} className="min-h-[58px] flex-1 rounded-[22px] bg-foreground/[0.06] text-[17px] font-bold text-foreground active:scale-[0.99]">{t("productEditor.leave.go")}</button>
                    <button type="button" onClick={() => setLeaving(null)} className="min-h-[58px] flex-1 rounded-[22px] bg-foreground text-[17px] font-extrabold text-background active:scale-[0.99]">{t("productEditor.leave.stay")}</button>
                </div>
            </PhoneActionSheet>
        </InkHead>
    );
}
