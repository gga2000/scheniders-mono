"use client";

import { Package, Download, Clock, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";

type ProductType = 'physical' | 'digital' | 'service' | 'bundle';

interface ProductTypeSelectorProps {
    value: ProductType;
    onChange: (type: ProductType) => void;
    disabled?: boolean;
    mode?: "create" | "edit";
    /** Inside a «خيارات أكثر» row: no box or heading of its own (the row names it). */
    bare?: boolean;
}

const PRODUCT_TYPES = [
    {
        type: 'physical' as const,
        icon: Package,
        color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
        activeColor: 'bg-emerald-500 text-white',
    },
    {
        type: 'digital' as const,
        icon: Download,
        color: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
        activeColor: 'bg-blue-500 text-white',
    },
    {
        type: 'service' as const,
        icon: Clock,
        color: 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
        activeColor: 'bg-purple-500 text-white',
    },
    {
        type: 'bundle' as const,
        icon: Layers,
        color: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
        activeColor: 'bg-amber-500 text-white',
    },
];

export function ProductTypeSelector({ value, onChange, disabled, mode, bare = false }: ProductTypeSelectorProps) {
    const { t } = useLanguage();
    const handleSelect = (type: ProductType) => {
        if (disabled) return;
        if (mode === "edit" && type !== value) {
            const confirmed = window.confirm(t("products.ed.typeChangeConfirm"));
            if (!confirmed) return;
        }
        onChange(type);
    };

    return (
        <div className={bare ? "space-y-4" : "bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-4"}>
            {!bare && (
                <h2 className="text-sm font-semibold text-muted uppercase tracking-wider">
                    {t("products.ed.type")}
                </h2>
            )}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {PRODUCT_TYPES.map((pt) => {
                    const isActive = value === pt.type;
                    const Icon = pt.icon;
                    return (
                        <button
                            key={pt.type}
                            type="button"
                            onClick={() => handleSelect(pt.type)}
                            className={cn(
                                "relative flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all text-center",
                                isActive
                                    ? "border-[var(--foreground)] bg-[var(--card-bg)] shadow-sm"
                                    : "border-[var(--card-border)] hover:border-[var(--ink)]/30 bg-[var(--background)]",
                                disabled && "opacity-50 cursor-not-allowed"
                            )}
                        >
                            <div className={cn(
                                "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
                                isActive ? pt.activeColor : pt.color
                            )}>
                                <Icon className="w-5 h-5" />
                            </div>
                            <div>
                                <p className={cn(
                                    "text-sm font-semibold",
                                    isActive ? "text-foreground" : "text-muted"
                                )}>
                                    {t(`products.ed.type.${pt.type}`)}
                                </p>
                                <p className="text-xs text-muted mt-0.5 leading-tight">
                                    {t(`products.ed.type.${pt.type}Hint`)}
                                </p>
                            </div>
                            {isActive && (
                                <div className="absolute top-2 end-2 w-2 h-2 rounded-full bg-[var(--foreground)]" />
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
