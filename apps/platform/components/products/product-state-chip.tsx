"use client";

import {
    CircleDollarSign,
    Hourglass,
    Moon,
    Package,
    TrendingDown,
    Turtle,
    Zap,
    type LucideIcon,
} from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { ProductState, ProductStateKey } from "@/lib/products/product-state";
import { cn } from "@/lib/utils";

const LOOK: Record<ProductStateKey, { icon: LucideIcon; tone: string }> = {
    belowCost: { icon: TrendingDown, tone: "bg-rose-500/10 text-rose-700 dark:text-rose-300" },
    runsOut: { icon: Hourglass, tone: "bg-amber-500/10 text-amber-800 dark:text-amber-300" },
    neverSold: { icon: Moon, tone: "bg-violet-500/10 text-violet-700 dark:text-violet-300" },
    sleeping: { icon: Moon, tone: "bg-violet-500/10 text-violet-700 dark:text-violet-300" },
    noCost: { icon: CircleDollarSign, tone: "bg-[var(--background)] text-foreground" },
    fast: { icon: Zap, tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
    slow: { icon: Turtle, tone: "bg-orange-500/10 text-orange-700 dark:text-orange-300" },
    surplus: { icon: Package, tone: "bg-blue-500/10 text-blue-700 dark:text-sky-300" },
};

const YEAR_DAYS = 365;

function stateLabel({ key, days }: ProductState, t: ReturnType<typeof useLanguage>["t"]): string {
    if (days === undefined) return t(`products.state.${key}`);
    if (days < 1) return t(`products.state.${key}Today`);
    // Nobody plans by «13,320 days».
    if (key === "surplus" && days > YEAR_DAYS) return t("products.state.surplusYear");
    return t(`products.state.${key}`, { count: days });
}

/** One product state as an icon and a short phrase: «يخلص بـ 4 أيام», «نايم من شهر». */
export function ProductStateChip({ state, className }: { state: ProductState; className?: string }) {
    const { t } = useLanguage();
    const { icon: Icon, tone } = LOOK[state.key];
    const label = stateLabel(state, t);
    return (
        <span
            data-testid={`product-state-${state.key}`}
            className={cn("inline-flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold", tone, className)}
        >
            <Icon className="h-3 w-3 shrink-0" aria-hidden />
            <bdi className="whitespace-nowrap">{label}</bdi>
        </span>
    );
}
