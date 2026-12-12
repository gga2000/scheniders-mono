"use client";

import { useState } from "react";
import { isBuiltInPart, partShows, samePart, type PagePart, type PartsChange } from "@scheniders/shared";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { newPartId, useSavePageParts } from "@/hooks/use-page-parts";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { partName } from "./part-meta";
import type { NewPart } from "./add-part-popover";
import type { Scope, ScopeCategory } from "./scope-picker";

/**
 * What the owner does to the shop's list, from the settings page or from a
 * product's page: each change writes only the parts it touches, and a removal
 * says so with «رجّعه» to undo it. Removing from the whole shop asks first.
 */
export function usePartActions(parts: readonly PagePart[] | undefined, categories: readonly ScopeCategory[]) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { save } = useSavePageParts();
    const [asking, setAsking] = useState<PagePart | null>(null);
    const nameOf = (p: PagePart) => partName(p, t);
    /** Changes one part's fields, wherever it now sits in the list. */
    const edit = (part: PagePart, change: (p: PagePart) => Partial<PagePart>): PartsChange => (all) =>
        all.map((p) => (samePart(p, part) ? { ...p, ...change(p) } : p));
    // The toast's «رجّعه» puts back only the fields this change set: a rename made since stays.
    const undoable = (part: PagePart, change: (p: PagePart) => Partial<PagePart>, message: string) => {
        const keys = Object.keys(change(part)) as (keyof PagePart)[];
        const was: Partial<PagePart> = Object.fromEntries(keys.map((k) => [k, part[k]]));
        void save(edit(part, change)).then(
            () => toast.success(message, { action: { label: t("pageParts.restore"), onClick: () => void save(edit(part, () => was)) } }),
            () => undefined,
        );
    };

    const removeAll = (part: PagePart) => undoable(part, () => ({ removed_at: new Date().toISOString() }), t("pageParts.removedToast", { name: nameOf(part) }));

    return {
        rename: (part: PagePart, name: string) => {
            const trimmed = name.trim().slice(0, 60);
            // A built-in left empty takes its own name back; the owner's part keeps its old one.
            const next = trimmed || (isBuiltInPart(part.kind) ? null : part.name);
            if (next !== part.name) void save(edit(part, () => ({ name: next })));
        },
        setScope: (part: PagePart, scope: Scope) =>
            void save(edit(part, () => ({ category_ids: scope.ids, hidden_category_ids: scope.ids === null ? scope.hidden : [] }))),
        /** A fixed text's words or a table's headings, the same on every product. */
        saveBody: (part: PagePart, body: string) => void save(edit(part, () => ({ body: body.trim().slice(0, 2000) }))),
        /**
         * Takes a part off one category's products. On «every product» it stays
         * on every other one, new categories included; off the last category
         * it shows on, it leaves the list.
         */
        removeFrom: (part: PagePart, category: ScopeCategory) => {
            const message = t("pageParts.removedFromToast", { name: nameOf(part), category: category.name });
            if (part.category_ids === null) {
                const left = categories.filter((c) => c.id !== category.id && !part.hidden_category_ids.includes(c.id));
                if (left.length === 0) return removeAll(part);
                return undoable(part, (p) => ({ hidden_category_ids: [...p.hidden_category_ids.filter((id) => id !== category.id), category.id] }), message);
            }
            const rest = part.category_ids.filter((id) => id !== category.id);
            if (rest.length === 0) return removeAll(part);
            undoable(part, (p) => ({ category_ids: (p.category_ids ?? rest).filter((id) => id !== category.id) }), message);
        },
        /** Asks, then takes the part off every product. */
        askRemove: (part: PagePart) => setAsking(part),
        /** Back on the list, and on this category's products when one is given. */
        restore: (part: PagePart, categoryId?: string | null) =>
            void save(
                edit(part, (p) => {
                    const back = { ...p, removed_at: null };
                    if (!categoryId || partShows(back, categoryId)) return { removed_at: null };
                    return back.category_ids === null
                        ? { removed_at: null, hidden_category_ids: back.hidden_category_ids.filter((id) => id !== categoryId) }
                        : { removed_at: null, category_ids: [...back.category_ids, categoryId] };
                }),
            ),
        /** Adds the owner's part at the end of the list; resolves to its id once it is written. */
        add: async (part: NewPart): Promise<string | null> => {
            const id = newPartId();
            try {
                await save((all) => [...all, { id, ...part, hidden_category_ids: [], position: all.length, removed_at: null }]);
                toast.success(t("pageParts.addedToast", { name: part.name }));
                return id;
            } catch {
                return null;
            }
        },
        /** Moves a part to where another one is, in the list as it is now. */
        move: (part: PagePart, over: PagePart) =>
            void save((all) => {
                const from = all.findIndex((p) => samePart(p, part));
                const to = all.findIndex((p) => samePart(p, over));
                if (from < 0 || to < 0) return all;
                const next = [...all];
                const [moved] = next.splice(from, 1);
                next.splice(to, 0, moved);
                return next;
            }),
        /** The «شيله من كل المتجر» question; render it once. */
        removeDialog: (
            <Dialog open={!!asking} onOpenChange={(open) => !open && setAsking(null)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle dir={textDir} className="text-left">
                            {asking ? t("pageParts.confirmRemove.title", { name: nameOf(asking) }) : ""}
                        </DialogTitle>
                        <DialogDescription dir={textDir} className="text-left">{t("pageParts.confirmRemove.body")}</DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <button type="button" onClick={() => setAsking(null)} className="h-10 rounded-xl px-4 text-sm font-medium text-foreground hover:bg-[var(--background)]">
                            {t("pageParts.cancel")}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                if (asking) removeAll(asking);
                                setAsking(null);
                            }}
                            className="h-10 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700"
                        >
                            {t("pageParts.remove")}
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        ),
    };
}
