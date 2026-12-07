"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, Save, RotateCcw, Circle, ExternalLink, Lock } from "lucide-react";
import { motion } from "framer-motion";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ProductEditorMenu } from "./product-editor-menu";

interface ProductEditorHeaderProps {
    productName: string;
    mode: "create" | "edit";
    isDirty: boolean;
    saving: boolean;
    status: 'draft' | 'active' | 'archived';
    onSave: () => void;
    onDiscard: () => void;
    onDuplicate?: () => void;
    /** Archive or bring back (the ⋯ menu); the change is kept with Save, like every field. */
    onArchive?: () => void;
    onRestore?: () => void;
    /** «ظاهر بالمتجر»: left out for a supply, which the store never shows, and for an archived product. */
    visible?: { on: boolean; onChange: (on: boolean) => void };
    /** The saved product's page on the store; left out while it cannot be opened there. */
    storeUrl?: string;
    /** A member without products.edit: the page reads, nothing saves. */
    readOnly?: boolean;
    /** The save state (saved, unsaved, saving, failed). */
    children?: React.ReactNode;
    /** The row under the header that jumps to each part of the page; it stays on screen with the header. */
    nav?: React.ReactNode;
}

/** Pill buttons share one shape across the header (the app's rounded look). */
const pill =
    "h-10 px-4 inline-flex items-center gap-2 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-sm font-medium text-foreground hover:border-[var(--foreground-muted)] transition-colors";

export function ProductEditorHeader({
    productName,
    mode,
    isDirty,
    saving,
    status,
    onSave,
    onDiscard,
    onDuplicate,
    onArchive,
    onRestore,
    visible,
    storeUrl,
    readOnly = false,
    children,
    nav,
}: ProductEditorHeaderProps) {
    const router = useRouter();
    const { t } = useLanguage();
    const textDir = useTextDir();

    const statusColors = {
        draft: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
        active: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
        archived: "bg-gray-100 text-gray-600 dark:bg-gray-500/15 dark:text-gray-300",
    };

    const goBack = () => {
        if (isDirty && !window.confirm(t("products.ed.leaveUnsaved"))) return;
        // Back to the list as it was left (search and filters live in its URL).
        if (window.history.length > 1) router.back();
        else router.push("/products");
    };

    return (
        <div className="sticky top-0 z-30 bg-[var(--background)]/90 backdrop-blur-xl border-b border-[var(--card-border)]">
            <div className="max-w-[1320px] mx-auto px-3 sm:px-8 pt-3 sm:pt-4 pb-2 flex items-center justify-between gap-2 sm:gap-4">
                {/* Left: back, where you are, save state */}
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
                    {readOnly ? (
                        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-muted shrink-0">
                            <Lock className="w-3.5 h-3.5" />
                            {t("products.ed.readOnly")}
                        </span>
                    ) : children ? (
                        <div className="shrink-0">{children}</div>
                    ) : isDirty ? (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="flex items-center gap-1.5 text-amber-600 shrink-0 dark:text-amber-300"
                        >
                            <Circle className="w-2 h-2 fill-current" />
                            <span className="text-xs font-medium">{t("products.ed.unsaved")}</span>
                        </motion.div>
                    ) : null}
                </div>

                {/* Right: actions */}
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    {visible && (
                        <label className="flex items-center gap-2.5 px-2 text-sm font-medium text-foreground cursor-pointer has-[:disabled]:cursor-not-allowed">
                            <span>{t("products.ed.showInStore")}</span>
                            <Switch
                                checked={visible.on}
                                onCheckedChange={visible.onChange}
                                disabled={readOnly}
                                aria-describedby="product-visible-note"
                            />
                            <span id="product-visible-note" className="sr-only">
                                {visible.on ? t("products.ed.visible") : t("products.ed.hidden")}
                            </span>
                        </label>
                    )}
                    {storeUrl && (
                        <a href={storeUrl} target="_blank" rel="noopener noreferrer" className={pill}>
                            <ExternalLink className="w-4 h-4" />
                            <span className="hidden sm:inline">{t("products.ed.openInStore")}</span>
                        </a>
                    )}
                    {!readOnly && isDirty && (
                        <button onClick={onDiscard} aria-label={t("products.ed.discard")} className={pill}>
                            <RotateCcw className="w-4 h-4" />
                            <span className="hidden sm:inline">{t("products.ed.discard")}</span>
                        </button>
                    )}
                    {!readOnly && mode === "edit" && (
                        <ProductEditorMenu onDuplicate={onDuplicate} onArchive={onArchive} onRestore={onRestore} />
                    )}
                    {!readOnly && (
                        <button
                            onClick={onSave}
                            data-guide="product-save"
                            disabled={saving || (!isDirty && mode === "edit")}
                            className="h-10 px-5 sm:px-6 inline-flex items-center gap-2 rounded-full bg-[var(--ink)] text-white text-sm font-semibold hover:opacity-90 transition-all disabled:bg-transparent disabled:text-[var(--foreground-muted)] disabled:border disabled:border-[var(--card-border)] disabled:cursor-not-allowed"
                        >
                            {saving ? (
                                <>
                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                    {t("products.ed.saving")}
                                </>
                            ) : (
                                <>
                                    <Save className="w-4 h-4" />
                                    {mode === "create" ? t("products.ed.create") : t("products.ed.save")}
                                </>
                            )}
                        </button>
                    )}
                </div>
            </div>
            {nav && <div className="max-w-[1320px] mx-auto px-3 sm:px-8">{nav}</div>}
        </div>
    );
}
