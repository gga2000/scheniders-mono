"use client";

// Which product (or category) the canvas shows on the product and category
// pages. Every product shares one page, but what the page shows is the
// product's own: its sizes, the cars it fits, its options. So the merchant
// picks the one to look at, instead of guessing from the store's first.

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { PageId } from "@scheniders/shared";
import { useBuilderCategories, useBuilderProducts } from "@/hooks/use-builder-resources";
import { STRINGS, t } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import type { CanvasSubject } from "@/lib/editor-shell-utils";
import { ChoiceList, ResourceRow } from "./resource-picker";

/** The list's row for the whole store: no category has an empty slug. */
const ALL = "";

export function CanvasSubjectPicker({
    page,
    value,
    onChange,
}: {
    page: PageId;
    value: CanvasSubject;
    onChange: (next: CanvasSubject) => void;
}) {
    if (page === "product") return <ProductSubject value={value.product} onChange={(product) => onChange({ ...value, product })} />;
    if (page === "category") return <CategorySubject value={value.category} onChange={(category) => onChange({ ...value, category })} />;
    return null;
}

interface SubjectProps {
    value: string | undefined;
    onChange: (next: string) => void;
}

function ProductSubject({ value, onChange }: SubjectProps) {
    const { data } = useBuilderProducts();
    // The canvas draws what shoppers get, and they never get a hidden product.
    const choices = (data ?? []).filter((p) => p.is_visible !== false).map((p) => ({ id: p.id, name: p.name, image_url: p.image_url }));
    return <Subject kind="product" choices={choices} value={value} onChange={onChange} />;
}

function CategorySubject({ value, onChange }: SubjectProps) {
    const locale = useEditorLocale();
    const { data } = useBuilderCategories();
    const own = (data ?? []).flatMap((c) => (c.slug && c.in_store ? [{ id: c.slug, name: c.name, image_url: c.image_url }] : []));
    if (own.length === 0) return null;
    const choices = [{ id: ALL, name: t(STRINGS.canvas_subject.all_products, locale), image_url: null }, ...own];
    return <Subject kind="category" choices={choices} value={value} onChange={onChange} />;
}

function Subject({
    kind,
    choices,
    value,
    onChange,
}: SubjectProps & { kind: "product" | "category"; choices: { id: string; name: string; image_url: string | null }[] }) {
    const locale = useEditorLocale();
    const [open, setOpen] = useState(false);
    // One product, or none yet: nothing to choose between.
    if (choices.length < 2) return null;
    const chosen = value === undefined ? undefined : choices.find((c) => c.id === value);
    return (
        <div data-testid="canvas-subject" className="absolute bottom-3 right-3 z-10">
            {open && (
                <>
                    <div className="fixed inset-0" onClick={() => setOpen(false)} aria-hidden="true" />
                    <div className="absolute bottom-full right-0 mb-2 w-72">
                        <ChoiceList
                            choices={choices}
                            locale={locale}
                            onPick={(id) => {
                                onChange(id);
                                setOpen(false);
                            }}
                        />
                    </div>
                </>
            )}
            <button
                type="button"
                data-testid="canvas-subject-open"
                aria-expanded={open}
                onClick={() => setOpen((o) => !o)}
                className="relative inline-flex h-8 max-w-72 items-center gap-1.5 rounded-full border border-(--card-border) bg-(--card-bg)/90 px-3 text-[11px] font-semibold text-foreground shadow-(--card-shadow) backdrop-blur-sm transition-colors hover:border-(--border-hover)"
            >
                {chosen ? (
                    <>
                        <span className="shrink-0 text-muted-foreground">{t(STRINGS.canvas_subject[`${kind}_label`], locale)}</span>
                        <ResourceRow image={chosen.image_url} name={chosen.name} small />
                    </>
                ) : (
                    t(STRINGS.canvas_subject[`${kind}_pick`], locale)
                )}
                <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
        </div>
    );
}
