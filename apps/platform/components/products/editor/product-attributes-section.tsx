"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { CAR_FIT_KEY, WORKS_ON_KEY, showsForCategory, toLatinDigits, type ProductAttributeDef } from "@scheniders/shared";
import { LazyPart } from "@/components/layout/lazy-part";
import { useAttributeDefsQuery } from "@/hooks/use-product-attributes-query";
import { useLanguage } from "@/hooks/use-language";
import { useStoreLooks } from "@/hooks/use-store-looks";
import { missingLookDetails } from "@/lib/store-templates/size-looks";
import { EditorChapter } from "./editor-chapter";
import { NumberBox } from "./number-box";
import type { SpecChanges } from "./use-spec-changes";
import { cn } from "@/lib/utils";

/**
 * Details the store reads word by word, each filled in its own field: the cars a part fits, the materials a tool
 * works on. Only a shop that keeps one downloads its names.
 */
const OWN_FIELD = new Map([
    [CAR_FIT_KEY, () => import("./car-fit-field").then((m) => m.CarFitField)],
    [WORKS_ON_KEY, () => import("./materials-field").then((m) => m.MaterialsField)],
]);
/** Only a shop whose look has details of its own downloads the offer. */
const loadLookDetailsOffer = () => import("./look-details-offer").then((m) => m.LookDetailsOffer);

/** Pick the merchant's own label, falling back across languages. */
export function attributeLabel(i18n: Record<string, string> | undefined, lang: string, fallback = ""): string {
    if (!i18n) return fallback;
    return (lang === "ar" ? i18n.ar ?? i18n.en : i18n.en ?? i18n.ar) ?? fallback;
}

// Each box takes its words' direction, and lines up left with the rest of the page.
const inputCls =
    "w-full text-left px-3 py-2 rounded-xl bg-[var(--card-bg)] border border-[var(--card-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]";

/**
 * How far one move of the slider goes: 0.1, 0.2, 0.5, 1, 2, 5, 10… two hundred stops across at the most, and
 * never so few that an arrow key (a hundredth of the way) stays where it is. The box beside it takes any number.
 */
export function sliderStep(span: number): number {
    const least = Math.max(span / 200, 0.1);
    const unit = 10 ** Math.floor(Math.log10(least) + 1e-9);
    return [1, 2, 5, 10].map((n) => n * unit).find((n) => n >= least - 1e-9) ?? unit;
}

/**
 * Values for ONE attribute. Each kind gets the control that suits it, and
 * every control goes through the same set/clear pair (held until «احفظ») —
 * an empty control takes the spec off rather than storing a blank, so "no
 * value" and "the empty string" cannot drift apart.
 */
function AttributeField({
    def,
    value,
    onSave,
    onClear,
}: {
    def: ProductAttributeDef;
    value: unknown;
    onSave: (v: unknown) => void;
    onClear: () => void;
}) {
    const { t, language } = useLanguage();
    const name = attributeLabel(def.name_i18n, language, def.key);

    switch (def.kind) {
        case "enum": {
            const current = typeof value === "string" ? value : null;
            return (
                <Field name={name} onClear={current ? onClear : undefined}>
                    <div className="flex flex-wrap gap-2">
                        {def.options.map((o) => (
                            <button
                                key={o.value}
                                type="button"
                                aria-pressed={current === o.value}
                                onClick={() => (current === o.value ? onClear() : onSave(o.value))}
                                className={cn(
                                    "px-3 py-1.5 rounded-lg text-sm border transition-colors",
                                    current === o.value
                                        ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                                        : "border-[var(--card-border)] hover:bg-[var(--background)]",
                                )}
                            >
                                {attributeLabel(o.label_i18n, language, o.value)}
                            </button>
                        ))}
                    </div>
                </Field>
            );
        }

        case "range": {
            const current = typeof value === "number" ? value : null;
            // The shop's unit may carry «٥»: one kind of digit beside the number («4 من 5», not «4 ٥ من»).
            const unit = toLatinDigits(attributeLabel(def.unit_i18n, language));
            const { range_min: min, range_max: max } = def;
            const step = sliderStep(max - min);
            // On round numbers whatever the range starts at (1 to 3,000 W: 20, 40…, not 21, 41…), and its two ends.
            const slide = (raw: string) => onSave(Math.min(max, Math.max(min, Number((Math.round(Number(raw) / step) * step).toFixed(1)))));
            return (
                <Field name={name} onClear={current !== null ? onClear : undefined}>
                    <div className="flex items-start gap-4">
                        {/* Not set yet: a faint track, so the thumb at the start does not read as a value; a tap anywhere sets it. */}
                        <input
                            type="range"
                            className={cn("h-11 min-w-0 flex-1 accent-[var(--ink)]", current === null && "opacity-35")}
                            min={min}
                            max={max}
                            step="any"
                            value={current ?? min}
                            aria-label={name}
                            aria-valuetext={current === null ? t("attributes.value.unset") : `${current} ${unit}`.trim()}
                            // Held until «احفظ», so dragging writes nothing on the way.
                            onChange={(e) => slide(e.target.value)}
                            onClick={(e) => current === null && slide(e.currentTarget.value)}
                        />
                        {/* Typed, for a number nobody lands on by dragging («1450»). */}
                        <NumberBox
                            className="w-40 shrink-0"
                            label={name}
                            value={current}
                            onChange={(n) => (n === null ? onClear() : onSave(n))}
                            min={min}
                            max={max}
                            unit={unit}
                            placeholder={t("attributes.value.unset")}
                        />
                    </div>
                </Field>
            );
        }

        case "boolean": {
            const current = typeof value === "boolean" ? value : null;
            return (
                <Field name={name} onClear={current !== null ? onClear : undefined}>
                    <div className="flex gap-2">
                        {[true, false].map((v) => (
                            <button
                                key={String(v)}
                                type="button"
                                aria-pressed={current === v}
                                onClick={() => onSave(v)}
                                className={cn(
                                    "px-3 py-1.5 rounded-lg text-sm border transition-colors",
                                    current === v
                                        ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                                        : "border-[var(--card-border)] hover:bg-[var(--background)]",
                                )}
                            >
                                {t(v ? "common.yes" : "common.no")}
                            </button>
                        ))}
                    </div>
                </Field>
            );
        }

        case "text": {
            const ownField = OWN_FIELD.get(def.key);
            if (ownField)
                return (
                    <LazyPart
                        load={ownField}
                        when
                        props={{ name, value, onSave, onClear }}
                        fallback={
                            <Field name={name}>
                                <div className="h-10 animate-pulse rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)]" />
                            </Field>
                        }
                    />
                );
            const current = (value ?? {}) as Record<string, string>;
            const write = (lang: "ar" | "en", text: string) => {
                const next = { ...current, [lang]: text };
                const any = Object.values(next).some((s) => s.trim().length > 0);
                if (any) onSave(next);
                else onClear();
            };
            return (
                <Field name={name}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {/* Held as it is typed: the bar shows it at once, and leaving asks first. */}
                        <input
                            dir="auto"
                            className={inputCls}
                            value={current.ar ?? ""}
                            onChange={(e) => write("ar", e.target.value)}
                            placeholder={t("attributes.nameAr")}
                            aria-label={`${name} — ${t("attributes.nameAr")}`}
                        />
                        <input
                            dir="auto"
                            className={inputCls}
                            value={current.en ?? ""}
                            onChange={(e) => write("en", e.target.value)}
                            placeholder={t("attributes.nameEn")}
                            aria-label={`${name} — ${t("attributes.nameEn")}`}
                        />
                    </div>
                </Field>
            );
        }

        case "group_list": {
            const current = (value ?? {}) as Record<string, string[]>;
            const write = (key: string, items: string[]) => {
                const next = { ...current };
                if (items.length > 0) next[key] = items;
                else delete next[key];
                if (Object.keys(next).length > 0) onSave(next);
                else onClear();
            };
            return (
                <Field name={name}>
                    <div className="space-y-2">
                        {def.group_keys.map((g) => (
                            <div key={g.key} className="grid grid-cols-[7rem_1fr] gap-2 items-center">
                                <span className="text-sm text-muted truncate">{attributeLabel(g.label_i18n, language, g.key)}</span>
                                <ListInput
                                    items={current[g.key] ?? []}
                                    onChange={(items) => write(g.key, items)}
                                    label={`${name} — ${attributeLabel(g.label_i18n, language, g.key)}`}
                                />
                            </div>
                        ))}
                    </div>
                    <p className="mt-1.5 text-xs text-muted">{t("attributes.value.listHelp")}</p>
                </Field>
            );
        }
    }
}

const splitList = (raw: string) => raw.split(/[,،]/).map((s) => s.trim()).filter(Boolean);

/**
 * Words split by commas, held as they are typed. The box keeps what the merchant typed (a trailing «، »
 * included); only a change from outside, such as «رجّع الكل» or the next product, puts new words in it.
 */
function ListInput({ items, onChange, label }: { items: string[]; onChange: (items: string[]) => void; label: string }) {
    const joined = items.join("، ");
    const [text, setText] = useState(joined);
    if (splitList(text).join("، ") !== joined) setText(joined);
    return (
        <input
            dir="auto"
            className={inputCls}
            value={text}
            onChange={(e) => {
                setText(e.target.value);
                onChange(splitList(e.target.value));
            }}
            aria-label={label}
        />
    );
}

function Field({
    name,
    onClear,
    children,
}: {
    name: string;
    onClear?: () => void;
    children: React.ReactNode;
}) {
    const { t } = useLanguage();
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">{name}</span>
                {onClear && (
                    <button
                        type="button"
                        onClick={onClear}
                        aria-label={`${t("attributes.value.clear")} ${name}`}
                        className="-my-2 -me-2 inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:bg-[var(--background)] hover:text-foreground"
                    >
                        <X className="w-3 h-3" />
                        {t("attributes.value.clear")}
                    </button>
                )}
            </div>
            {children}
        </div>
    );
}

/** The product's specs, from the shop's own list (/products?tab=attributes). Changes wait for «احفظ». */
export function ProductAttributesSection({ changes, categoryId }: { changes: SpecChanges; categoryId?: string | null }) {
    const { t } = useLanguage();
    const { data: allDefs, refetch } = useAttributeDefsQuery();
    // Only the fields for this product's category (a field's «يطلع لـ», on the page parts list).
    const defs = (allDefs ?? []).filter((def) => showsForCategory(def.category_ids, categoryId));
    const looks = useStoreLooks();
    const missing = missingLookDetails(looks, allDefs ?? []);
    const offer = allDefs && missing.length > 0 && (
        <LazyPart
            load={loadLookDetailsOffer}
            when
            silent
            props={{ looks, missing, after: Math.max(0, ...allDefs.map((def) => def.display_order)) }}
        />
    );
    // The shop's list opens in another tab, so specs held here are not lost on the way; it is read again on return.
    useEffect(() => {
        const onFocus = () => void refetch();
        window.addEventListener("focus", onFocus);
        return () => window.removeEventListener("focus", onFocus);
    }, [refetch]);

    if (defs.length === 0 && !offer) {
        return (
            <EditorChapter id="section-attributes" title={t("products.ed.nav.details")}>
                <p className="text-sm text-muted">
                    {t("attributes.value.noTaxonomy")}{" "}
                    <Link href="/products?tab=attributes" target="_blank" rel="noopener" className="underline hover:no-underline">
                        {t("attributes.value.defineThem")}
                    </Link>
                </p>
            </EditorChapter>
        );
    }

    return (
        <EditorChapter
            id="section-attributes"
            title={t("products.ed.nav.details")}
            actions={
                <Link href="/products?tab=attributes" target="_blank" rel="noopener" className="text-sm text-muted underline hover:no-underline">
                    {t("attributes.value.manage")}
                </Link>
            }
        >
            <div className="space-y-5">
                {defs.map((def) => (
                    <AttributeField
                        key={def.id}
                        def={def}
                        value={changes.values[def.id]}
                        onSave={(v) => changes.set(def.id, v)}
                        onClear={() => changes.unset(def.id)}
                    />
                ))}
                {offer}
            </div>
        </EditorChapter>
    );
}
