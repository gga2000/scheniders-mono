"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChartNoAxesColumn, ExternalLink, Lock } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ProductEditorMenu } from "./product-editor-menu";

interface ProductEditorHeaderProps {
    productName: string;
    mode: "create" | "edit";
    /** Leaving with unsaved changes asks first. */
    isDirty: boolean;
    status: 'draft' | 'active' | 'archived';
    onDuplicate?: () => void;
    /** Archive or bring back (the ⋯ menu); the change is kept with the save bar, like every field. */
    onArchive?: () => void;
    onRestore?: () => void;
    /** «ظاهر بالمتجر»: left out for a supply, which the store never shows, and for an archived product. */
    visible?: { on: boolean; onChange: (on: boolean) => void };
    /** The saved product's page on the store; left out while it cannot be opened there. */
    storeUrl?: string;
    /** The product's report; left out for a new product and a supply. */
    reportUrl?: string;
    /** A member without products.edit: the page reads, nothing saves. */
    readOnly?: boolean;
}

/** Pill buttons share one shape across the header (the app's rounded look). */
const pill =
    "h-10 px-4 inline-flex items-center gap-2 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-sm font-medium text-foreground hover:border-[var(--foreground-muted)] transition-colors";

export function ProductEditorHeader({
    productName,
    mode,
    isDirty,
    status,
    onDuplicate,
    onArchive,
    onRestore,
    visible,
    storeUrl,
    reportUrl,
    readOnly = false,
}: ProductEditorHeaderProps) {
    const router = useRouter();
    const { t } = useLanguage();
    const textDir = useTextDir();

    const statusColors = {
        draft: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
        active: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
        archived: "bg-gray-100 text-gray-600 dark:bg-gray-500/15 dark:text-gray-300",
    };

    // Leaving with unsaved changes asks first, in the page's own words (the browser's confirm box
    // said OK/Cancel in the browser's language).
    const [askLeave, setAskLeave] = useState(false);
    const leave = () => {
        // Back to the list as it was left (search and filters live in its URL).
        if (window.history.length > 1) router.back();
        else router.push("/products");
    };
    const goBack = () => (isDirty ? setAskLeave(true) : leave());

    return (
        <div className="sticky top-0 z-30 bg-[var(--background)]/90 backdrop-blur-xl border-b border-[var(--card-border)]">
            <div className="max-w-[1480px] mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-4">
                {/* Left: back and where you are */}
                <div className="flex items-center gap-3 min-w-0">
                    <button
                        onClick={goBack}
                        aria-label={t("products.ed.back")}
                        className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] hover:border-[var(--foreground-muted)] transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4 text-foreground" />
                    </button>
                    <div dir={textDir} className="min-w-0 flex items-baseline gap-2 text-sm">
                        <button type="button" onClick={goBack} className="shrink-0 text-muted hover:text-foreground transition-colors">
                            {t("nav.products")}
                        </button>
                        <span aria-hidden className="text-[var(--foreground-muted)]/60">/</span>
                        <h1 className="min-w-0 max-w-[22rem] truncate font-semibold text-foreground">
                            {mode === "create" ? t("products.ed.newProduct") : (productName || t("products.ed.untitled"))}
                        </h1>
                    </div>
                    {/* Active is the normal case and says nothing; only archived (or an old draft) earns a pill. */}
                    {status !== "active" && (
                        <span className={`hidden sm:inline px-3 py-1 rounded-full text-xs font-medium shrink-0 ${statusColors[status]}`}>
                            {t(`products.ed.status.${status}`)}
                        </span>
                    )}
                    {readOnly && (
                        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-muted shrink-0">
                            <Lock className="w-3.5 h-3.5" />
                            {t("products.ed.readOnly")}
                        </span>
                    )}
                </div>

                {/* Right: actions */}
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    {visible && (
                        <label className="flex items-center gap-2.5 px-2 text-sm font-medium text-foreground cursor-pointer has-[:disabled]:cursor-not-allowed">
                            <span>{t("products.ed.showInStore")}</span>
                            <Switch
                                id="product-visible"
                                checked={visible.on}
                                onCheckedChange={visible.onChange}
                                disabled={readOnly}
                            />
                        </label>
                    )}
                    {reportUrl && (
                        // With unsaved changes it opens beside the page, so nothing typed is lost.
                        <Link href={reportUrl} target={isDirty ? "_blank" : undefined} className={pill}>
                            <ChartNoAxesColumn className="w-4 h-4" />
                            <span className="hidden sm:inline">{t("productReport.title")}</span>
                        </Link>
                    )}
                    {storeUrl && (
                        <a href={storeUrl} target="_blank" rel="noopener noreferrer" className={pill}>
                            <ExternalLink className="w-4 h-4" />
                            <span className="hidden sm:inline">{t("products.ed.openInStore")}</span>
                        </a>
                    )}
                    {!readOnly && mode === "edit" && (
                        <ProductEditorMenu onDuplicate={onDuplicate} onArchive={onArchive} onRestore={onRestore} />
                    )}
                </div>
            </div>
            <Dialog open={askLeave} onOpenChange={setAskLeave}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle dir={textDir} className="text-left">{t("productEditor.leave.title")}</DialogTitle>
                        <DialogDescription dir={textDir} className="text-left">{t("productEditor.leave.body")}</DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <button type="button" onClick={() => setAskLeave(false)} className="h-10 rounded-xl px-4 text-sm font-medium text-foreground hover:bg-[var(--background)]">
                            {t("productEditor.leave.stay")}
                        </button>
                        <button type="button" onClick={leave} className="h-10 rounded-xl bg-foreground px-4 text-sm font-semibold text-background hover:opacity-90">
                            {t("productEditor.leave.go")}
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
