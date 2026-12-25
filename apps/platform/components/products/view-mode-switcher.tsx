"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { BarChart3, Check, ChevronDown, Columns3, FolderTree, Grid3X3, List, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { useProductStore, type ViewMode } from "@/store/use-product-store";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";

const PRIMARY = [
    { mode: "grid", icon: Grid3X3, label: "products.views.grid" },
    { mode: "list", icon: List, label: "products.views.list" },
] as const;

const MORE = [
    { mode: "sheet", icon: Table2, label: "products.views.sheet" },
    { mode: "category", icon: FolderTree, label: "products.views.category" },
    { mode: "kanban", icon: Columns3, label: "products.views.kanban" },
    { mode: "heatmap", icon: BarChart3, label: "products.views.heatmap" },
] as const;

const itemClasses =
    "flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-foreground outline-none cursor-pointer data-[highlighted]:bg-[var(--background)]";

interface ViewModeSwitcherProps {
    /** The margin heatmap shows cost, so only products.manage gets it. */
    canSeeHeatmap: boolean;
    /** The sheet is for typing in, so people who only look don't get it. */
    canEdit: boolean;
}

/**
 * Grid and list stay one click away; the rarer views sit in one labelled
 * menu, which names the active one when it is in use.
 */
export function ViewModeSwitcher({ canSeeHeatmap, canEdit }: ViewModeSwitcherProps) {
    const { t } = useLanguage();
    const viewMode = useProductStore((s) => s.viewMode);
    const setViewMode = useProductStore((s) => s.setViewMode);
    const more = MORE.filter((v) => (v.mode !== "heatmap" || canSeeHeatmap) && (v.mode !== "sheet" || canEdit));
    // The margin heatmap is Business's advanced analytics; on a lower plan it carries the lock.
    const analyticsPro = usePlanFeature("analytics.pro");
    const showUpgrade = useUpgradeStore((s) => s.show);
    const choose = (mode: ViewMode) => {
        if (mode === "heatmap" && !analyticsPro.allowed) showUpgrade("analytics.pro");
        else setViewMode(mode);
    };
    const activeMore = more.find((v) => v.mode === viewMode);

    return (
        <div className="flex h-10 items-center bg-[var(--background)] rounded-xl p-1 border border-[var(--card-border)]">
            {PRIMARY.map(({ mode, icon: Icon, label }) => (
                <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={cn(
                        "relative flex h-full w-8 items-center justify-center rounded-lg transition-all before:absolute before:-inset-1.5 before:content-['']",
                        viewMode === mode ? "bg-[var(--ink)] text-white" : "text-muted hover:text-foreground"
                    )}
                    title={t(label)}
                    aria-label={t(label)}
                    aria-pressed={viewMode === mode}
                >
                    <Icon className="w-4 h-4" />
                </button>
            ))}
            <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                    <button
                        type="button"
                        className={cn(
                            "flex items-center gap-1.5 h-full px-2.5 rounded-lg text-sm transition-all",
                            activeMore ? "bg-[var(--ink)] text-white" : "text-muted hover:text-foreground"
                        )}
                    >
                        {activeMore ? <activeMore.icon className="w-4 h-4" /> : null}
                        {activeMore ? t(activeMore.label) : t("products.views.more")}
                        <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                    <DropdownMenu.Content
                        align="end"
                        sideOffset={6}
                        className="z-50 w-52 bg-[var(--card-bg)] rounded-xl shadow-lg border border-[var(--card-border)] p-1"
                    >
                        <DropdownMenu.RadioGroup value={viewMode} onValueChange={(v) => choose(v as ViewMode)}>
                            {more.map(({ mode, icon: Icon, label }) => (
                                <DropdownMenu.RadioItem key={mode} value={mode} className={cn(itemClasses, mode === "sheet" && "max-lg:hidden")}>
                                    <Icon className="w-4 h-4 text-muted" />
                                    <span className="flex-1">{t(label)}</span>
                                    {mode === "heatmap" && <PlanTabLock feature="analytics.pro" />}
                                    <DropdownMenu.ItemIndicator>
                                        <Check className="w-4 h-4" />
                                    </DropdownMenu.ItemIndicator>
                                </DropdownMenu.RadioItem>
                            ))}
                        </DropdownMenu.RadioGroup>
                    </DropdownMenu.Content>
                </DropdownMenu.Portal>
            </DropdownMenu.Root>
        </div>
    );
}
