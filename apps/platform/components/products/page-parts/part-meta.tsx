import { AlignLeft, Info, LayoutGrid, List, ListChecks, Palette, Table2, type LucideIcon } from "lucide-react";
import type { PagePart, PagePartKind } from "@scheniders/shared";
import { cn } from "@/lib/utils";

type T = (key: string, params?: Record<string, string | number>) => string;

const ICON: Record<PagePartKind, LucideIcon> = {
    description: AlignLeft,
    cards: LayoutGrid,
    specs: ListChecks,
    choices: Palette,
    text: AlignLeft,
    list: List,
    table: Table2,
    fixed: Info,
};

/** One soft tint per kind, so a part is found by its colour in a long list. */
const TINT: Record<PagePartKind, string> = {
    description: "bg-sky-50 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
    cards: "bg-violet-50 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
    specs: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
    choices: "bg-amber-50 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
    text: "bg-sky-50 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
    list: "bg-rose-50 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
    table: "bg-orange-50 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300",
    fixed: "bg-stone-100 text-stone-700 dark:bg-white/10 dark:text-stone-200",
};

/** A built-in part's own name, when the shop gave it none. */
const DEFAULT_NAME: Record<"description" | "cards" | "specs" | "choices", string> = {
    description: "productEditor.parts.description",
    cards: "productEditor.parts.cards",
    specs: "productEditor.parts.specs",
    choices: "productEditor.parts.sizes",
};

/** The built-in's own name, for «leave it empty to use …». */
export function defaultPartName(kind: PagePartKind, t: T): string {
    return kind in DEFAULT_NAME ? t(DEFAULT_NAME[kind as keyof typeof DEFAULT_NAME]) : "";
}

export function partName(part: Pick<PagePart, "kind" | "name">, t: T): string {
    return part.name ?? defaultPartName(part.kind, t);
}

export function PartIcon({ kind, className }: { kind: PagePartKind; className?: string }) {
    const Icon = ICON[kind];
    return (
        <span aria-hidden className={cn("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", TINT[kind], className)}>
            <Icon className="h-4 w-4" />
        </span>
    );
}

interface Named {
    id: string;
    name: string;
}

/** Where a part shows, in a few words: «كل المنتجات», or its categories. */
export function scopeSummary(scope: { ids: readonly string[] | null; hidden: readonly string[] }, categories: readonly Named[], t: T): string {
    const namesOf = (ids: readonly string[]) => {
        const names = ids.flatMap((id) => categories.find((c) => c.id === id)?.name ?? []);
        return names.length <= 2 ? names.join("، ") : t("pageParts.scope.more", { names: names.slice(0, 2).join("، "), count: names.length - 2 });
    };
    if (scope.ids !== null) return namesOf(scope.ids);
    const hidden = scope.hidden.filter((id) => categories.some((c) => c.id === id));
    return hidden.length > 0 ? t("pageParts.scope.allBut", { names: namesOf(hidden) }) : t("pageParts.scope.all");
}

/** A part's scope, for the picker. */
export const partScope = (part: { category_ids: string[] | null; hidden_category_ids: string[] }) => ({ ids: part.category_ids, hidden: part.hidden_category_ids });
