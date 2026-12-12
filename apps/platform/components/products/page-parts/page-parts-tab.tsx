"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Lock, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { isBuiltInPart, type PagePart } from "@scheniders/shared";
import { usePageParts, useSaveFieldScope } from "@/hooks/use-page-parts";
import { useAttributeDefsQuery } from "@/hooks/use-product-attributes-query";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { attributeLabel } from "../editor/product-attributes-section";
import { AddPartPopover } from "./add-part-popover";
import { PartIcon, defaultPartName, partName, partScope } from "./part-meta";
import { ScopePicker, type ScopeCategory } from "./scope-picker";
import { useScopeCategories } from "./use-scope-categories";
import { usePartActions } from "./use-part-actions";

/**
 * «أجزاء صفحة المنتج» (Ali 12 Dec 2026): one list for the whole shop. The
 * owner adds, removes, renames and orders parts, and each part, and each
 * spec field, says which products it is for.
 */
export function PagePartsTab() {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const canEdit = usePermission().can(PERMISSIONS.EDIT_PRODUCTS);
    const { parts } = usePageParts();
    const { categories, counts } = useScopeCategories();
    const actions = usePartActions(parts, categories);
    const live = (parts ?? []).filter((p) => !p.removed_at);
    const removed = (parts ?? []).filter((p) => p.removed_at);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );
    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!parts || !over || active.id === over.id) return;
        const part = parts.find((p) => p.id === active.id);
        const target = parts.find((p) => p.id === over.id);
        if (part && target) actions.move(part, target);
    };

    return (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section aria-labelledby="page-parts-title" className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6">
                <h2 id="page-parts-title" dir={textDir} className="text-left text-[20px] font-bold text-foreground">{t("pageParts.title")}</h2>
                <p dir={textDir} className="mt-1 text-left text-[14px] text-muted">{t("pageParts.lead")}</p>

                <fieldset disabled={!canEdit} className="mt-5 min-w-0">
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                        <SortableContext items={live.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                            <ul className="divide-y divide-[var(--card-border)] border-y border-[var(--card-border)]">
                                {live.map((part) => (
                                    <PartRow key={part.id} part={part} categories={categories} counts={counts} actions={actions} canEdit={canEdit} />
                                ))}
                            </ul>
                        </SortableContext>
                    </DndContext>

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                        <AddPartPopover
                            restorable={removed.map((part) => ({ part, name: partName(part, t) }))}
                            onAdd={(p) => void actions.add(p)}
                            onRestore={(p) => actions.restore(p)}
                        >
                            <button
                                type="button"
                                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--foreground)] px-4 text-[14px] font-semibold text-[var(--card-bg)] transition-opacity hover:opacity-90"
                            >
                                <Plus aria-hidden className="h-4 w-4" />
                                {t("pageParts.add")}
                            </button>
                        </AddPartPopover>
                    </div>

                    {removed.length > 0 && (
                        <div className="mt-6">
                            <h3 dir={textDir} className="text-left text-[14px] font-semibold text-foreground">{t("pageParts.removed.title")}</h3>
                            <p dir={textDir} className="text-left text-[13px] text-muted">{t("pageParts.removed.hint")}</p>
                            <ul className="mt-2 flex flex-wrap gap-2">
                                {removed.map((part) => (
                                    <li key={part.id}>
                                        <button
                                            type="button"
                                            onClick={() => actions.restore(part)}
                                            className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--background)] pe-3 ps-1.5 text-[13px] text-foreground transition-colors hover:bg-[var(--card-border)]/50"
                                        >
                                            <PartIcon kind={part.kind} className="h-6 w-6 rounded-full" />
                                            <span dir="auto">{partName(part, t)}</span>
                                            <span className="inline-flex items-center gap-1 text-muted">
                                                <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                                                {t("pageParts.restore")}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </fieldset>
                {actions.removeDialog}
            </section>

            <aside className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5">
                <h3 dir={textDir} className="text-left text-[15px] font-bold text-foreground">{t("pageParts.how.title")}</h3>
                <ul dir={textDir} className="mt-3 list-disc space-y-2.5 ps-5 text-left text-[13.5px] leading-relaxed text-foreground/85">
                    <li>{t("pageParts.how.single")}</li>
                    <li>{t("pageParts.how.mixed")}</li>
                    <li>{t("pageParts.how.remove")}</li>
                </ul>
            </aside>
        </div>
    );
}

interface PartRowProps {
    part: PagePart;
    categories: readonly ScopeCategory[];
    counts: Readonly<Record<string, number>>;
    actions: ReturnType<typeof usePartActions>;
    canEdit: boolean;
}

function PartRow({ part, categories, counts, actions, canEdit }: PartRowProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const name = partName(part, t);
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: part.id });

    return (
        <li
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            className={cn("bg-[var(--card-bg)] py-3", isDragging && "relative z-10 rounded-xl shadow-lg")}
        >
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    ref={setActivatorNodeRef}
                    {...attributes}
                    {...listeners}
                    aria-label={t("pageParts.drag", { name })}
                    className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center rounded text-muted hover:text-foreground active:cursor-grabbing"
                >
                    <GripVertical className="h-4 w-4" />
                </button>
                <PartIcon kind={part.kind} />
                <PartName part={part} name={name} onRename={(n) => actions.rename(part, n)} canEdit={canEdit} />
                <span dir={textDir} className="hidden min-w-0 truncate text-[13px] text-muted sm:inline">
                    {t(`pageParts.kind.${part.kind}`)}
                    {/* The store design places these two itself: the list orders them on the product page only. */}
                    {(part.kind === "specs" || part.kind === "choices") && ` · ${t("pageParts.placedByDesign")}`}
                </span>
                <span className="ms-auto flex shrink-0 items-center gap-1.5">
                    {part.kind === "choices" ? (
                        // Sizes stay on every product that has them: the shopper picks one to order.
                        <span dir={textDir} className="inline-flex h-9 items-center gap-1.5 px-3 text-[13px] text-muted">
                            <Lock aria-hidden className="h-3.5 w-3.5" />
                            {t("pageParts.choicesPinned")}
                        </span>
                    ) : (
                        <>
                            <ScopePicker name={name} value={partScope(part)} categories={categories} counts={counts} onChange={(next) => actions.setScope(part, next)} disabled={!canEdit} />
                            <button
                                type="button"
                                onClick={() => actions.askRemove(part)}
                                aria-label={`${t("pageParts.remove")} ${name}`}
                                className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </>
                    )}
                </span>
            </div>
            {part.kind === "specs" && <SpecFields categories={categories} counts={counts} canEdit={canEdit} />}
            {(part.kind === "fixed" || part.kind === "table") && <PartBody key={part.body ?? ""} part={part} onSave={(body) => actions.saveBody(part, body)} />}
        </li>
    );
}

/** The part's name; the pen turns it into a box. Enter or leaving the box saves, Esc puts it back. */
function PartName({ part, name, onRename, canEdit }: { part: PagePart; name: string; onRename: (name: string) => void; canEdit: boolean }) {
    const { t } = useLanguage();
    const [editing, setEditing] = useState(false);
    const [text, setText] = useState(part.name ?? "");
    const input = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (editing) input.current?.select();
    }, [editing]);
    if (editing) {
        const done = (keep: boolean) => {
            setEditing(false);
            if (keep) onRename(text);
            else setText(part.name ?? "");
        };
        return (
            <span className="min-w-0 flex-1">
                <input
                    ref={input}
                    dir="auto"
                    value={text}
                    maxLength={60}
                    aria-label={t("pageParts.nameLabel")}
                    placeholder={defaultPartName(part.kind, t)}
                    onChange={(e) => setText(e.target.value)}
                    onBlur={() => done(true)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") done(true);
                        if (e.key === "Escape") done(false);
                    }}
                    className="h-9 w-full max-w-[260px] rounded-lg border border-[var(--foreground)] bg-[var(--card-bg)] px-2.5 text-left text-[15px] font-semibold text-foreground outline-none"
                />
                {isBuiltInPart(part.kind) && (
                    <span className="mt-1 block text-left text-[12px] text-muted">{t("pageParts.renameHint", { name: defaultPartName(part.kind, t) })}</span>
                )}
            </span>
        );
    }
    return (
        <span className="flex min-w-0 items-center gap-1.5">
            <span dir="auto" className="min-w-0 truncate text-[15px] font-semibold text-foreground">{name}</span>
            {canEdit && (
                <button
                    type="button"
                    onClick={() => {
                        // The name may have changed elsewhere (the product page) since this box last showed.
                        setText(part.name ?? "");
                        setEditing(true);
                    }}
                    aria-label={`${t("pageParts.rename")} ${name}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-[var(--background)] hover:text-foreground"
                >
                    <Pencil className="h-3.5 w-3.5" />
                </button>
            )}
        </span>
    );
}

/** The specs part lists its fields; each says which products it is for. */
function SpecFields({ categories, counts, canEdit }: { categories: readonly ScopeCategory[]; counts: Readonly<Record<string, number>>; canEdit: boolean }) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const { data: defs } = useAttributeDefsQuery();
    const setFieldScope = useSaveFieldScope();
    return (
        <div className="mt-2.5 ps-[76px]">
            <div className="flex flex-wrap items-center gap-1.5">
                {(defs ?? []).map((def) => {
                    const label = attributeLabel(def.name_i18n, language, def.key);
                    return (
                        <ScopePicker
                            key={def.id}
                            size="chip"
                            prefix={label}
                            name={label}
                            value={{ ids: def.category_ids, hidden: [] }}
                            canHide={false}
                            categories={categories}
                            counts={counts}
                            onChange={(next) => setFieldScope({ id: def.id, categoryIds: next.ids })}
                            disabled={!canEdit}
                        />
                    );
                })}
                {defs && defs.length === 0 && <span dir={textDir} className="text-[13px] text-muted">{t("pageParts.noFields")}</span>}
                <Link
                    href="/products?tab=attributes"
                    className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[12.5px] font-semibold text-foreground transition-colors hover:bg-[var(--background)]"
                >
                    <Plus aria-hidden className="h-3.5 w-3.5" />
                    {t("pageParts.addField")}
                </Link>
            </div>
            {defs && defs.length > 0 && <p dir={textDir} className="mt-1.5 text-left text-[12.5px] text-muted">{t("pageParts.fieldScopeHint")}</p>}
        </div>
    );
}

/**
 * What a part holds for every product, written here: a fixed text's words, or
 * a table's column headings (each product's table starts with them).
 */
function PartBody({ part, onSave }: { part: PagePart; onSave: (body: string) => void }) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [text, setText] = useState(part.body ?? "");
    const table = part.kind === "table";
    const empty = !table && !text.trim();
    const save = () => !empty && text !== (part.body ?? "") && onSave(text);
    const field =
        "w-full max-w-[560px] rounded-xl border border-[var(--card-border)] bg-[var(--background)] px-3 text-left text-[14px] text-foreground outline-none focus:border-[var(--foreground)] focus:bg-[var(--card-bg)]";
    return (
        <div className="mt-2.5 ps-[76px]">
            {table ? (
                <label className="block space-y-1">
                    <span dir={textDir} className="block text-left text-[12.5px] font-medium text-muted">{t("pageParts.headingsLabel")}</span>
                    <input
                        dir="auto"
                        value={text}
                        maxLength={300}
                        placeholder={t("pageParts.headingsPh")}
                        onChange={(e) => setText(e.target.value)}
                        onBlur={save}
                        className={cn(field, "h-10 placeholder:text-muted-foreground")}
                    />
                    <span dir={textDir} className="block text-left text-[12.5px] text-muted">{t("pageParts.headingsHint")}</span>
                </label>
            ) : (
                <textarea
                    dir="auto"
                    rows={2}
                    value={text}
                    maxLength={2000}
                    aria-label={t("pageParts.bodyLabel")}
                    onChange={(e) => setText(e.target.value)}
                    onBlur={save}
                    aria-describedby={empty ? `${part.id}-empty` : undefined}
                    className={cn(field, "resize-none py-2 leading-relaxed")}
                />
            )}
            {empty && (
                <p id={`${part.id}-empty`} role="status" dir={textDir} className="mt-1 text-left text-[12.5px] text-rose-700 dark:text-rose-300">
                    {t("pageParts.fixedEmpty")}
                </p>
            )}
        </div>
    );
}
