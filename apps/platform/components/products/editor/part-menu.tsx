"use client";

import { useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight, EyeOff, MoreHorizontal, Pencil, Tag, Trash2 } from "lucide-react";
import { isBuiltInPart, type PagePart } from "@scheniders/shared";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { defaultPartName, partScope, scopeSummary } from "../page-parts/part-meta";
import { scopeHintKey, scopeTicked, tapScope, type ScopeCategory } from "../page-parts/scope-picker";
import type { usePartActions } from "../page-parts/use-part-actions";
import { menuItemClass } from "./product-editor-menu";

interface PartMenuProps {
    part: PagePart;
    name: string;
    /** The product's category: the part can come off it alone. */
    category: ScopeCategory | null;
    categories: readonly ScopeCategory[];
    counts: Readonly<Record<string, number>>;
    actions: ReturnType<typeof usePartActions>;
}

/**
 * A part's ⋯ on the product's page: rename it, say where it shows, take it off
 * this category or off the whole shop. Each changes the shop's list for every
 * product, at once, with «رجّعه» on a removal.
 */
export function PartMenu({ part, name, category, categories, counts, actions }: PartMenuProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [renaming, setRenaming] = useState(false);
    const [text, setText] = useState("");
    const [refused, setRefused] = useState(false);
    const [picking, setPicking] = useState(false);
    const scope = partScope(part);
    const tap = (row: string | "all") => {
        const next = tapScope(scope, row, categories, { picking });
        setRefused(next === "refused");
        setPicking(next === "pick");
        if (next !== "refused" && next !== "pick") actions.setScope(part, next);
    };
    const hint = scopeHintKey(scope, picking, refused);

    return (
        <>
            <DropdownMenu.Root
                onOpenChange={() => {
                    setRefused(false);
                    setPicking(false);
                }}
            >
                <DropdownMenu.Trigger asChild>
                    <button
                        type="button"
                        aria-label={t("pageParts.menu", { name })}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[var(--card-border)]/50 hover:text-foreground data-[state=open]:bg-[var(--card-border)]/50 data-[state=open]:text-foreground"
                    >
                        <MoreHorizontal className="h-4 w-4" />
                    </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                    <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-72 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-lg">
                        <DropdownMenu.Item
                            className={menuItemClass}
                            onSelect={() => {
                                setText(part.name ?? "");
                                setRenaming(true);
                            }}
                        >
                            <Pencil className="h-4 w-4" />
                            <span dir={textDir}>{t("pageParts.rename")}</span>
                        </DropdownMenu.Item>
                        {part.kind !== "choices" && (
                        <DropdownMenu.Sub>
                            <DropdownMenu.SubTrigger className={cn(menuItemClass, "data-[state=open]:bg-[var(--background)]")}>
                                <Tag className="h-4 w-4 shrink-0" />
                                <span dir={textDir} className="min-w-0 flex-1 truncate text-left">
                                    {t("pageParts.scope.label")} <span className="font-semibold">{scopeSummary(scope, categories, t)}</span>
                                </span>
                                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                            </DropdownMenu.SubTrigger>
                            <DropdownMenu.Portal>
                                <DropdownMenu.SubContent sideOffset={6} collisionPadding={12} className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-72 overflow-y-auto overscroll-contain rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-lg">
                                    <DropdownMenu.Label dir={textDir} className="px-3 pb-1 pt-1.5 text-left text-[12.5px] font-semibold text-muted">
                                        {t("pageParts.scope.title", { name })}
                                    </DropdownMenu.Label>
                                    <ScopeItem label={t("pageParts.scope.all")} checked={scopeTicked(scope, "all", picking)} onSelect={() => tap("all")} />
                                    {categories.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-[var(--card-border)]" />}
                                    {categories.map((c) => (
                                        <ScopeItem key={c.id} label={c.name} count={counts[c.id] ?? 0} checked={scopeTicked(scope, c.id, picking)} onSelect={() => tap(c.id)} />
                                    ))}
                                    {hint && (
                                        <p dir={textDir} role={refused ? "alert" : "status"} className={cn("mt-1 border-t border-[var(--card-border)] px-3 pb-1.5 pt-2 text-left text-[12.5px] leading-relaxed", refused ? "text-rose-700 dark:text-rose-300" : "text-muted")}>
                                            {t(hint)}
                                        </p>
                                    )}
                                </DropdownMenu.SubContent>
                            </DropdownMenu.Portal>
                        </DropdownMenu.Sub>
                        )}
                        {part.kind !== "choices" && <DropdownMenu.Separator className="my-1 h-px bg-[var(--card-border)]" />}
                        {category && part.kind !== "choices" && (
                            <DropdownMenu.Item className={menuItemClass} onSelect={() => actions.removeFrom(part, category)}>
                                <EyeOff className="h-4 w-4" />
                                <span dir={textDir}>{t("pageParts.removeFrom", { name: category.name })}</span>
                            </DropdownMenu.Item>
                        )}
                        {part.kind !== "choices" && (
                            <DropdownMenu.Item className={cn(menuItemClass, "text-rose-700 dark:text-rose-300")} onSelect={() => actions.askRemove(part)}>
                                <Trash2 className="h-4 w-4" />
                                <span dir={textDir}>{t("pageParts.removeAll")}</span>
                            </DropdownMenu.Item>
                        )}
                    </DropdownMenu.Content>
                </DropdownMenu.Portal>
            </DropdownMenu.Root>

            <Dialog open={renaming} onOpenChange={setRenaming}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle dir={textDir} className="text-left">{t("pageParts.rename")}</DialogTitle>
                    </DialogHeader>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            actions.rename(part, text);
                            setRenaming(false);
                        }}
                        className="space-y-1.5"
                    >
                        <input
                            autoFocus
                            dir="auto"
                            value={text}
                            maxLength={60}
                            aria-label={t("pageParts.nameLabel")}
                            placeholder={isBuiltInPart(part.kind) ? defaultPartName(part.kind, t) : undefined}
                            onChange={(e) => setText(e.target.value)}
                            className="h-11 w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-left text-[15px] text-foreground outline-none! focus:border-[var(--foreground)]"
                        />
                        {isBuiltInPart(part.kind) && (
                            <p dir={textDir} className="text-left text-[12.5px] text-muted">{t("pageParts.renameHint", { name: defaultPartName(part.kind, t) })}</p>
                        )}
                        <DialogFooter className="gap-2 pt-3">
                            <button type="button" onClick={() => setRenaming(false)} className="h-10 rounded-xl px-4 text-sm font-medium text-foreground hover:bg-[var(--background)]">
                                {t("pageParts.cancel")}
                            </button>
                            <button type="submit" className="h-10 rounded-xl bg-foreground px-4 text-sm font-semibold text-background hover:opacity-90">
                                {t("pageParts.save")}
                            </button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}

function ScopeItem({ label, count, checked, onSelect }: { label: string; count?: number; checked: boolean; onSelect: () => void }) {
    const { t } = useLanguage();
    return (
        <DropdownMenu.CheckboxItem
            checked={checked}
            // Stays open: ticking several categories is one job.
            onSelect={(e) => {
                e.preventDefault();
                onSelect();
            }}
            className={menuItemClass}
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
            <span dir="auto" className="min-w-0 flex-1 truncate text-left">{label}</span>
            {count !== undefined && <span className="shrink-0 text-[12.5px] tabular-nums text-muted">{t("pageParts.scope.count", { count })}</span>}
        </DropdownMenu.CheckboxItem>
    );
}
