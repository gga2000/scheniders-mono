"use client";

import { useState } from "react";
import { ArrowLeft, Plus, RotateCcw } from "lucide-react";
import { CUSTOM_PART_KINDS, type CustomPartKind, type PagePart } from "@scheniders/shared";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { PartIcon } from "./part-meta";
import type { ScopeCategory } from "./scope-picker";

export interface NewPart {
    kind: CustomPartKind;
    name: string;
    body: string | null;
    category_ids: string[] | null;
}

interface AddPartPopoverProps {
    /** On a product page: the product's category, so the new part can be for it alone. */
    category?: ScopeCategory | null;
    /** Parts this product (or the shop) doesn't show now: one click brings one back. */
    restorable: readonly { part: PagePart; name: string }[];
    onAdd: (part: NewPart) => void;
    onRestore: (part: PagePart) => void;
    /** The button that opens it. */
    children: React.ReactNode;
    align?: "start" | "end";
}

const field =
    "w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-left text-[14px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-[var(--foreground)]";

/**
 * «ضيف جزء»: pick what kind of part, name it, say where it shows. The same on
 * the settings page and on a product's page; on a product's page it can be
 * for this product's category alone, and parts it doesn't show can come back.
 */
export function AddPartPopover({ category, restorable, onAdd, onRestore, children, align = "start" }: AddPartPopoverProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [open, setOpen] = useState(false);
    const [kind, setKind] = useState<CustomPartKind | null>(null);
    const [name, setName] = useState("");
    const [body, setBody] = useState("");
    const [onlyHere, setOnlyHere] = useState(true);

    const reset = (next: boolean) => {
        setOpen(next);
        if (!next) {
            setKind(null);
            setName("");
            setBody("");
            setOnlyHere(true);
        }
    };
    const ready = !!kind && name.trim().length > 0 && (kind !== "fixed" || body.trim().length > 0);
    // A part by this name was taken off: bring it back, with what was written in it, instead of a second one.
    const same = restorable.find((r) => r.name.trim() === name.trim());
    const add = () => {
        if (!kind || !ready) return;
        onAdd({
            kind,
            name: name.trim().slice(0, 60),
            body: kind === "fixed" ? body.trim().slice(0, 2000) : null,
            category_ids: category && onlyHere ? [category.id] : null,
        });
        reset(false);
    };

    return (
        <Popover open={open} onOpenChange={reset}>
            <PopoverTrigger asChild>{children}</PopoverTrigger>
            <PopoverContent align={align} sideOffset={8} className="w-[340px] rounded-2xl border-[var(--card-border)] bg-[var(--card-bg)] p-2 shadow-lg">
                {!kind ? (
                    <div>
                        <p dir={textDir} className="px-2 pb-1 pt-1 text-left text-[13px] font-semibold text-muted">{t("pageParts.addMenu.title")}</p>
                        {CUSTOM_PART_KINDS.map((k) => (
                            <button
                                key={k}
                                type="button"
                                onClick={() => setKind(k)}
                                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[var(--background)]"
                            >
                                <PartIcon kind={k} />
                                <span className="min-w-0 flex-1">
                                    <span dir={textDir} className="block text-[14px] font-semibold text-foreground">{t(`pageParts.kind.${k}`)}</span>
                                    <span dir={textDir} className="block truncate text-[12.5px] text-muted">
                                        {t(`pageParts.kindHint.${k}`)} · {t(`pageParts.example.${k}`)}
                                    </span>
                                </span>
                            </button>
                        ))}
                        {/* Taken off the shop, or showing only on other categories' products: each says which. */}
                        {[restorable.filter((r) => r.part.removed_at), restorable.filter((r) => !r.part.removed_at)].map((group, i) =>
                            group.length === 0 ? null : (
                            <div key={i}>
                                <div className="my-1.5 border-t border-[var(--card-border)]" />
                                <p dir={textDir} className="px-2 pb-1 text-left text-[13px] font-semibold text-muted">{t(i === 0 ? "pageParts.addMenu.back" : "pageParts.addMenu.elsewhere")}</p>
                                <div className="max-h-40 overflow-y-auto">
                                    {group.map(({ part, name: partName }) => (
                                        <button
                                            key={part.id}
                                            type="button"
                                            onClick={() => {
                                                onRestore(part);
                                                reset(false);
                                            }}
                                            className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[var(--background)]"
                                        >
                                            <PartIcon kind={part.kind} className="h-7 w-7" />
                                            <span dir="auto" className="min-w-0 flex-1 truncate text-[14px] text-foreground">{partName}</span>
                                            {i === 0 ? <RotateCcw aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" /> : <Plus aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" />}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            ),
                        )}
                    </div>
                ) : (
                    <form
                        className="space-y-3 p-1"
                        onSubmit={(e) => {
                            e.preventDefault();
                            add();
                        }}
                    >
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setKind(null)}
                                aria-label={t("pageParts.addMenu.backTo")}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[var(--background)] hover:text-foreground"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </button>
                            <PartIcon kind={kind} className="h-7 w-7" />
                            <span dir={textDir} className="text-[14px] font-semibold text-foreground">{t(`pageParts.kind.${kind}`)}</span>
                        </div>
                        <label className="block space-y-1.5">
                            <span dir={textDir} className="block text-left text-[13px] text-muted">{t("pageParts.nameLabel")}</span>
                            <input
                                autoFocus
                                dir="auto"
                                value={name}
                                maxLength={60}
                                onChange={(e) => setName(e.target.value)}
                                placeholder={t("pageParts.namePh", { example: t(`pageParts.example.${kind}`) })}
                                className={cn(field, "h-10")}
                            />
                        </label>
                        {same && (
                            <div className="flex items-center gap-2 rounded-xl bg-[var(--background)] p-2 ps-3">
                                <span dir={textDir} className="min-w-0 flex-1 text-left text-[13px] text-foreground">{t(same.part.removed_at ? "pageParts.addMenu.same" : "pageParts.addMenu.sameElsewhere", { name: same.name })}</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        onRestore(same.part);
                                        reset(false);
                                    }}
                                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--card-bg)] px-2.5 text-[13px] font-semibold text-foreground shadow-sm transition-colors hover:bg-[var(--card-border)]/40"
                                >
                                    {same.part.removed_at ? <RotateCcw aria-hidden className="h-3.5 w-3.5" /> : <Plus aria-hidden className="h-3.5 w-3.5" />}
                                    {t(same.part.removed_at ? "pageParts.restore" : "pageParts.addMenu.showHere")}
                                </button>
                            </div>
                        )}
                        {kind === "fixed" && (
                            <label className="block space-y-1.5">
                                <span dir={textDir} className="block text-left text-[13px] text-muted">{t("pageParts.bodyLabel")}</span>
                                <textarea
                                    dir="auto"
                                    rows={3}
                                    value={body}
                                    maxLength={2000}
                                    onChange={(e) => setBody(e.target.value)}
                                    placeholder={t("pageParts.bodyPh")}
                                    className={cn(field, "resize-none py-2 leading-relaxed")}
                                />
                                <span dir={textDir} className="block text-left text-[12.5px] text-muted">{t("pageParts.kindHint.fixed")}</span>
                            </label>
                        )}
                        {category && (
                            <fieldset className="space-y-1.5">
                                <legend dir={textDir} className="mb-1.5 text-left text-[13px] text-muted">{t("pageParts.scope.label")}</legend>
                                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--background)] p-1">
                                    {[
                                        { here: true, label: category.name },
                                        { here: false, label: t("pageParts.scope.all") },
                                    ].map((o) => (
                                        <button
                                            key={String(o.here)}
                                            type="button"
                                            aria-pressed={onlyHere === o.here}
                                            onClick={() => setOnlyHere(o.here)}
                                            className={cn(
                                                "h-9 min-w-0 truncate rounded-lg px-2 text-[13px] font-medium transition-colors",
                                                onlyHere === o.here ? "bg-[var(--foreground)] text-[var(--card-bg)]" : "text-foreground hover:bg-[var(--card-bg)]",
                                            )}
                                        >
                                            <span dir="auto">{o.label}</span>
                                        </button>
                                    ))}
                                </div>
                            </fieldset>
                        )}
                        <button
                            type="submit"
                            disabled={!ready}
                            className="h-10 w-full rounded-xl bg-[var(--foreground)] text-[14px] font-semibold text-[var(--card-bg)] transition-opacity hover:opacity-90 disabled:opacity-40"
                        >
                            {t("pageParts.addMenu.add")}
                        </button>
                    </form>
                )}
            </PopoverContent>
        </Popover>
    );
}
