"use client";

import { useState } from "react";
import { Check, ChevronDown, Tag } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { scopeSummary } from "./part-meta";

export interface ScopeCategory {
    id: string;
    name: string;
}

/** Where a part or a spec field shows. ids null = every product, less `hidden`. */
export interface Scope {
    ids: string[] | null;
    hidden: string[];
}

interface ScopePickerProps {
    /** The part's (or field's) name, for the picker's title. */
    name: string;
    value: Scope;
    /** False for spec fields: they keep no taken-off list, so «every product» less one becomes a list. */
    canHide?: boolean;
    categories: readonly ScopeCategory[];
    /** Products in each category, beside its name. */
    counts?: Readonly<Record<string, number>>;
    onChange: (next: Scope) => void;
    disabled?: boolean;
    /** A small chip (spec fields) instead of the part row's pill. */
    size?: "row" | "chip";
    /** What the trigger says before the categories: «يطلع لـ», or a spec field's name. */
    prefix?: string;
}

/**
 * One tap in the «يطلع لـ» list. A ticked row = the part shows there.
 * - «كل المنتجات» on: every category is ticked; ticking one off takes the part
 *   off it alone, and a category made later still gets the part.
 * - Ticking «كل المنتجات» off asks for the categories ("pick"): nothing changes
 *   until one is ticked, which then is the only one.
 * - Ticking off the last category is refused: the part would show nowhere,
 *   and that is «شيله», not a scope.
 */
export function tapScope(
    value: Scope,
    tap: string | "all",
    categories: readonly ScopeCategory[],
    { picking = false, canHide = true }: { picking?: boolean; canHide?: boolean } = {},
): Scope | "pick" | "refused" {
    const all = value.ids === null;
    if (tap === "all") return all && !picking ? "pick" : { ids: null, hidden: [] };
    if (picking) return { ids: [tap], hidden: [] };
    if (all) {
        const shown = categories.filter((c) => !value.hidden.includes(c.id)).map((c) => c.id);
        if (value.hidden.includes(tap)) return { ids: null, hidden: value.hidden.filter((h) => h !== tap) };
        if (shown.length <= 1) return "refused";
        return canHide ? { ids: null, hidden: [...value.hidden, tap] } : { ids: shown.filter((id) => id !== tap), hidden: [] };
    }
    const ids = value.ids ?? [];
    if (ids.includes(tap)) return ids.length === 1 ? "refused" : { ids: ids.filter((v) => v !== tap), hidden: [] };
    return { ids: categories.flatMap((c) => (c.id === tap || ids.includes(c.id) ? [c.id] : [])), hidden: [] };
}

/** Is this row ticked: «all» or a category. */
export function scopeTicked(value: Scope, row: string | "all", picking: boolean): boolean {
    if (picking) return false;
    if (row === "all") return value.ids === null;
    return value.ids === null ? !value.hidden.includes(row) : value.ids.includes(row);
}

/** What the picker says under the list: a refused tap, the "pick one" step, or what a scope means. */
export function scopeHintKey(value: Scope, picking: boolean, refused: boolean): string | null {
    if (refused) return "pageParts.scope.keepOne";
    if (picking) return "pageParts.scope.pickOne";
    if (value.ids !== null) return "pageParts.scope.otherHint";
    return value.hidden.length > 0 ? "pageParts.scope.hiddenHint" : null;
}

/**
 * «يطلع لـ»: which products a part or a spec field is for. Every product, or
 * the categories ticked. A change saves at once; the picker stays open to
 * tick more.
 */
export function ScopePicker({ name, value, canHide = true, categories, counts, onChange, disabled, size = "row", prefix }: ScopePickerProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [refused, setRefused] = useState(false);
    const [picking, setPicking] = useState(false);
    const [query, setQuery] = useState("");
    // A long category list gets a search box: past 8 rows the eye stops scanning.
    const searchable = categories.length > 8;
    const shown = query.trim() ? categories.filter((c) => c.name.includes(query.trim())) : categories;

    const tap = (row: string | "all") => {
        const next = tapScope(value, row, categories, { picking, canHide });
        setRefused(next === "refused");
        setPicking(next === "pick");
        if (next !== "refused" && next !== "pick") onChange(next);
    };
    const hint = scopeHintKey(value, picking, refused);

    const summary = scopeSummary(value, categories, t);
    const everywhere = value.ids === null && value.hidden.length === 0;
    return (
        <Popover
            onOpenChange={() => {
                setRefused(false);
                setPicking(false);
                setQuery("");
            }}
        >
            <PopoverTrigger asChild disabled={disabled}>
                <button
                    type="button"
                    aria-label={`${prefix ?? t("pageParts.scope.label")} ${summary}`}
                    className={cn(
                        "inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground transition-colors hover:border-[var(--foreground-muted)] disabled:pointer-events-none disabled:opacity-60",
                        size === "row" ? "h-9 px-3 text-[13px]" : "h-7 px-2.5 text-[12px]",
                    )}
                >
                    {!prefix && <Tag aria-hidden className={size === "row" ? "h-3.5 w-3.5 text-muted" : "h-3 w-3 text-muted"} />}
                    {/* One run of text in the reading direction: «يطلع لـ كل المنتجات», «الموسم · عطور نسائية». */}
                    <span dir={textDir} className="min-w-0 truncate">
                        {prefix ? (
                            <>
                                <span className="font-semibold">{prefix}</span>
                                {/* A field on every product says only its name: the chips that differ stand out. */}
                                {!everywhere && <span className="text-muted"> · {summary}</span>}
                            </>
                        ) : (
                            <>
                                <span className="text-muted">{t("pageParts.scope.label")}</span> <span className="font-semibold">{summary}</span>
                            </>
                        )}
                    </span>
                    <ChevronDown aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" />
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                sideOffset={6}
                collisionPadding={12}
                className="flex max-h-[min(560px,var(--radix-popover-content-available-height))] w-[300px] flex-col rounded-2xl border-[var(--card-border)] bg-[var(--card-bg)] p-2 shadow-lg"
            >
                <p dir={textDir} className="px-2 pb-1.5 pt-1 text-left text-[13px] font-semibold text-muted">
                    {t("pageParts.scope.title", { name })}
                </p>
                <div role="group" aria-label={t("pageParts.scope.title", { name })} className="flex min-h-0 flex-1 flex-col">
                    <ScopeRow label={t("pageParts.scope.all")} checked={scopeTicked(value, "all", picking)} onClick={() => tap("all")} />
                    {categories.length > 0 && <div className="my-1 border-t border-[var(--card-border)]" />}
                    {searchable && (
                        <input
                            type="search"
                            dir="auto"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t("pageParts.scope.search")}
                            aria-label={t("pageParts.scope.search")}
                            className="mx-1 mb-1 h-9 shrink-0 rounded-lg border border-[var(--card-border)] bg-[var(--background)] px-2.5 text-left text-[13.5px] text-foreground outline-none focus:border-[var(--foreground)]"
                        />
                    )}
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                        {shown.length === 0 && <p dir={textDir} className="px-2 py-2 text-left text-[13px] text-muted">{t("pageParts.scope.noMatch")}</p>}
                        {shown.map((c) => (
                            <ScopeRow
                                key={c.id}
                                label={c.name}
                                count={counts?.[c.id] ?? 0}
                                checked={scopeTicked(value, c.id, picking)}
                                onClick={() => tap(c.id)}
                            />
                        ))}
                    </div>
                </div>
                {hint && (
                    <p dir={textDir} role={refused ? "alert" : "status"} className={cn("mt-1 shrink-0 border-t border-[var(--card-border)] px-2 pb-1 pt-2 text-left text-[12.5px] leading-relaxed", refused ? "text-rose-700 dark:text-rose-300" : "text-muted")}>
                        {t(hint)}
                    </p>
                )}
            </PopoverContent>
        </Popover>
    );
}

function ScopeRow({ label, count, checked, onClick }: { label: string; count?: number; checked: boolean; onClick: () => void }) {
    const { t } = useLanguage();
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={onClick}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[14px] text-foreground transition-colors hover:bg-[var(--background)]"
        >
            <span
                aria-hidden
                className={cn(
                    "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px]",
                    checked ? "border-[var(--foreground)] bg-[var(--foreground)] text-[var(--card-bg)]" : "border-[var(--foreground-muted)]",
                )}
            >
                {checked && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            <span dir="auto" className="min-w-0 flex-1 truncate">{label}</span>
            {count !== undefined && (
                <span className="shrink-0 text-[12.5px] tabular-nums text-muted">{t("pageParts.scope.count", { count })}</span>
            )}
        </button>
    );
}
