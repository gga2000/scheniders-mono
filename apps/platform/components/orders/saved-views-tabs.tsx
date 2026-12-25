"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FilterPreset } from "@/lib/supabase";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanTabLock } from "@/components/plans/plan-gate";
import {
    Bookmark,
    Plus,
    Check,
    Trash2,
    LayoutList,
} from "lucide-react";

interface SavedViewsTabsProps {
    presets: FilterPreset[];
    activePresetId: string | null;
    onSelect: (presetId: string) => void;
    onSave: (name: string) => void;
    onDelete: (presetId: string) => void;
    /** Whether this person may delete the view: their own, or any with orders.edit. */
    canDelete: (preset: FilterPreset) => boolean;
    onClearFilter: () => void;
}

export function SavedViewsTabs({
    presets,
    activePresetId,
    onSelect,
    onSave,
    onDelete,
    canDelete,
    onClearFilter,
}: SavedViewsTabsProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [newName, setNewName] = useState("");
    // The menu opens on the page itself, under its button: inside the
    // toolbar's sideways-scrolling strip it was cut off after its first line.
    const buttonRef = useRef<HTMLButtonElement>(null);
    const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
    useEffect(() => {
        if (!isOpen) return;
        const close = () => setIsOpen(false);
        window.addEventListener("scroll", close, { passive: true });
        window.addEventListener("resize", close);
        return () => {
            window.removeEventListener("scroll", close);
            window.removeEventListener("resize", close);
        };
    }, [isOpen]);
    const toggleMenu = () => {
        const rect = buttonRef.current?.getBoundingClientRect();
        setMenuPos(rect ? { top: rect.bottom + 8, left: rect.left } : null);
        setIsOpen(!isOpen);
    };
    const { t } = useLanguage();
    // Saved views are Team's (orders.filters, round 7). On Start the views a
    // shop saved stay listed and can be deleted; opening one or saving a new
    // one opens Team's panel (freeze, never take away). «All orders» stays.
    const viewsLocked = !usePlanFeature("orders.filters").allowed;
    const showUpgrade = useUpgradeStore((s) => s.show);
    const openUpgrade = () => {
        setIsOpen(false);
        showUpgrade("orders.filters");
    };

    const handleSave = () => {
        if (newName.trim()) {
            onSave(newName.trim());
            setNewName("");
            setIsCreating(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter") {
            handleSave();
        } else if (e.key === "Escape") {
            setIsCreating(false);
            setNewName("");
            setIsOpen(false);
        }
    };

    // Find active preset name
    const activePresetName = activePresetId
        ? presets.find(p => p.id === activePresetId)?.name
        : t("orders.views.allOrders");

    return (
        <div className="relative z-50">
            {/* An icon like its neighbours (Ali 12-13: "an icon, not a wide thing"). The old pill
                showed «كل الطلبات» with the old brand-red star; the view's name now shows on hover
                and in the menu, and a picked saved view fills the bookmark amber. */}
            <button
                ref={buttonRef}
                type="button"
                onClick={toggleMenu}
                title={activePresetId === null ? t("orders.views.title") : `${t("orders.views.title")} · ${activePresetName ?? ""}`}
                aria-label={activePresetId === null ? t("orders.views.title") : `${t("orders.views.title")} · ${activePresetName ?? ""}`}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                data-testid="saved-views-button"
                className={cn(
                    "p-2.5 rounded-xl transition-all duration-300",
                    isOpen || activePresetId !== null
                        ? "bg-white text-foreground shadow-sm ring-1 ring-black/5 dark:bg-[#2A2A2A] dark:text-white dark:ring-white/10"
                        : "text-muted-foreground hover:bg-lime-50 hover:text-foreground dark:hover:bg-white/5"
                )}
            >
                <Bookmark className={cn("w-4 h-4", activePresetId !== null && "text-amber-500 fill-amber-500")} />
            </button>

            {typeof document !== "undefined" && createPortal(
            <AnimatePresence>
                {isOpen && (
                    <>
                        {/* Backdrop to close */}
                        <div
                            className="fixed inset-0 z-[9998]"
                            onClick={() => setIsOpen(false)}
                        />

                        {/* Dropdown Menu */}
                        <motion.div
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                            transition={{ duration: 0.2 }}
                            style={menuPos ?? undefined}
                            data-testid="saved-views-menu"
                            className="fixed w-72 p-2 rounded-2xl bg-white/90 backdrop-blur-xl border border-white/20 shadow-2xl z-[9999] flex flex-col gap-1 dark:bg-[#1E1E1E] dark:border-[#333333] dark:shadow-[0_12px_40px_rgba(0,0,0,0.5)]"
                        >
                            <div className="px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                                {t("orders.views.switchView")}
                            </div>

                            {/* All Orders Option */}
                            <button
                                onClick={() => {
                                    onClearFilter();
                                    setIsOpen(false);
                                }}
                                className={cn(
                                    "flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all",
                                    activePresetId === null
                                        ? "bg-black/[0.05] text-foreground dark:bg-white/10 dark:text-white"
                                        : "hover:bg-black/5 text-foreground dark:hover:bg-white/5 dark:text-[#D4D4D4]"
                                )}
                            >
                                <div className="flex items-center gap-2">
                                    <LayoutList className={cn("w-4 h-4", activePresetId === null ? "text-foreground" : "text-muted-foreground")} />
                                    <span>{t("orders.views.allOrders")}</span>
                                </div>
                                {activePresetId === null && <Check className="w-4 h-4" />}
                            </button>

                            {/* Separator, then the saved views. With none saved yet the list and its line stay out:
                                two lines with nothing between them read as a gap. */}
                            {presets.length > 0 && <div className="h-px bg-black/5 my-1 dark:bg-white/5" />}

                            {/* Presets List */}
                            <div className="max-h-60 overflow-y-auto scrollbar-hide flex flex-col gap-1 empty:hidden">
                                {presets.map((preset) => (
                                    <div
                                        key={preset.id}
                                        className={cn(
                                            "group flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all relative overflow-hidden",
                                            activePresetId === preset.id
                                                ? "bg-amber-500/10 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"
                                                : "hover:bg-black/5 text-foreground dark:hover:bg-white/5 dark:text-[#D4D4D4]"
                                        )}
                                    >
                                        <button
                                            onClick={() => {
                                                if (viewsLocked) return openUpgrade();
                                                onSelect(preset.id);
                                                setIsOpen(false);
                                            }}
                                            className="flex-1 flex items-center gap-2 text-left"
                                        >
                                            <div className="flex items-center gap-2">
                                                <Bookmark className={cn("w-4 h-4", activePresetId === preset.id ? "fill-amber-500 text-amber-500" : "text-muted-foreground")} />
                                                <span className="truncate">{preset.name}</span>
                                                <PlanTabLock feature="orders.filters" />
                                            </div>
                                        </button>

                                        {activePresetId === preset.id && <Check className="w-4 h-4 mr-2" />}

                                        {/* Shown on hover with a mouse. A touch screen (iPad) has no hover, so
                                            there it always shows: a finger never taps an invisible delete. */}
                                        {canDelete(preset) && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onDelete(preset.id);
                                                }}
                                                className="opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 p-1 rounded-full hover:bg-rose-100 text-rose-500 transition-all"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>

                            {/* Separator */}
                            <div className="h-px bg-black/5 my-1 dark:bg-white/5" />

                            {/* Save New View */}
                            {isCreating ? (
                                <div className="p-2 bg-black/5 rounded-xl dark:bg-white/5">
                                    <input
                                        type="text"
                                        value={newName}
                                        onChange={(e) => setNewName(e.target.value)}
                                        onKeyDown={handleKeyDown}
                                        placeholder={t("orders.views.viewNamePlaceholder")}
                                        autoFocus
                                        className="w-full px-3 py-2 text-sm bg-white border border-black/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-black/10 mb-2 dark:focus:ring-white/15 dark:bg-[#2A2A2A] dark:border-[#333] dark:text-white dark:placeholder:text-[#666]"
                                    />
                                    <div className="flex gap-2">
                                        <button
                                            onClick={handleSave}
                                            disabled={!newName.trim()}
                                            className="flex-1 py-1.5 bg-foreground text-(--card-bg) text-xs font-semibold rounded-lg disabled:opacity-50"
                                        >
                                            {t("orders.views.save")}
                                        </button>
                                        <button
                                            onClick={() => {
                                                setIsCreating(false);
                                                setNewName("");
                                            }}
                                            className="px-3 py-1.5 bg-transparent border border-black/10 text-xs font-semibold rounded-lg dark:border-[#333] dark:text-[#A1A1A1]"
                                        >
                                            {t("orders.views.cancel")}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <button
                                    onClick={() => (viewsLocked ? openUpgrade() : setIsCreating(true))}
                                    data-testid="saved-views-save"
                                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-muted-foreground hover:bg-black/5 hover:text-foreground transition-all dark:hover:bg-white/5"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>{t("orders.views.saveCurrentView")}</span>
                                    <PlanTabLock feature="orders.filters" />
                                </button>
                            )}
                        </motion.div>
                    </>
                )}
            </AnimatePresence>,
            document.body,
            )}
        </div>
    );
}
