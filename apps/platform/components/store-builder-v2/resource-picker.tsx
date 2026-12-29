"use client";

// =====================================================================
// Resource pickers — Builder v2
// =====================================================================
// Section props reference products, categories and destinations by raw
// value. These render that reference as something a merchant can
// recognise and choose, while storing exactly what the section schema
// already expects — so switching a field to a picker never rewrites a
// stored value or changes what the storefront reads.
// =====================================================================

import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, ChevronDown, GripVertical, Search, X } from "lucide-react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import {
    LINK_PAGES,
    buildHref,
    classifyHref,
    isLinkPagePath,
    type LinkTargetKind,
} from "@/lib/section-field-widgets";
import { useEditorCustomPages, useEditorPageAnchors } from "@/lib/editor-link-targets-context";
import {
    useBuilderAttributes,
    useBuilderCategories,
    useBuilderProducts,
    type BuilderCategory,
    type BuilderProduct,
} from "@/hooks/use-builder-resources";
import { cn } from "@/lib/utils";

const FIELD_CLS =
    "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

function Label({ children }: { children: React.ReactNode }) {
    return <span className="mb-1 block text-left! text-xs font-medium text-muted-foreground">{children}</span>;
}

/** Thumbnail + name row, shared by the entity pickers. */
export function ResourceRow({
    image,
    name,
    note,
    muted,
    small = false,
}: {
    /** null = it has none yet, an empty square; left out = its kind has none. */
    image?: string | null;
    name: string;
    note?: string;
    muted?: boolean;
    /** In a pill: a smaller photo, and no empty square without one. */
    small?: boolean;
}) {
    const box = small ? "h-5 w-5 rounded-full" : "h-7 w-7 rounded";
    return (
        <span className={cn("flex min-w-0 items-center", small ? "gap-1.5" : "gap-2")}>
            {image ? (
                // unoptimized: a product or category image can be any URL a
                // merchant saved, not only hosts in images.remotePatterns, and
                // an optimized <Image> refuses the rest.
                <Image src={image} alt="" width={28} height={28} unoptimized className={cn("shrink-0 object-cover", box)} />
            ) : (
                image !== undefined && !small && <span className={cn("shrink-0 bg-muted", box)} />
            )}
            <span className={cn("min-w-0 truncate", muted && "text-muted-foreground")}>{name}</span>
            {note && <span className="shrink-0 text-xs text-muted-foreground">· {note}</span>}
        </span>
    );
}

interface Choice {
    id: string;
    name: string;
    image_url?: string | null;
    note?: string;
}

/** Searchable dropdown over a list of choices. */
export function ChoiceList({
    choices,
    onPick,
    locale,
    exclude,
}: {
    choices: Choice[];
    onPick: (id: string) => void;
    locale: LocaleCode;
    exclude?: Set<string>;
}) {
    const [query, setQuery] = useState("");
    // Opened at the foot of the settings column, the list would lie under its edge.
    const listRef = useRef<HTMLDivElement>(null);
    // In braces: newer Chrome answers scrollIntoView with a promise, and React
    // would call whatever an effect returns as its clean-up.
    useEffect(() => {
        listRef.current?.scrollIntoView?.({ block: "nearest" });
    }, []);
    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return choices
            .filter((c) => !exclude?.has(c.id))
            .filter((c) => !q || c.name.toLowerCase().includes(q));
    }, [choices, query, exclude]);

    return (
        <div ref={listRef} className="rounded-lg border border-border bg-popover shadow-md">
            <div className="flex items-center gap-2 border-b border-border px-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <input
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={tx(STRINGS.picker.search, locale)}
                    aria-label={tx(STRINGS.picker.search, locale)}
                    className="w-full bg-transparent py-2 text-sm focus:outline-none"
                />
            </div>
            <ul className="max-h-64 overflow-y-auto py-1">
                {filtered.length === 0 && (
                    <li className="px-3 py-3 text-sm text-muted-foreground">
                        {tx(STRINGS.picker.no_results, locale)}
                    </li>
                )}
                {filtered.map((c) => (
                    <li key={c.id}>
                        <button
                            type="button"
                            onClick={() => onPick(c.id)}
                            className="flex w-full items-center px-2 py-1.5 text-left text-sm hover:bg-muted"
                        >
                            <ResourceRow image={c.image_url} name={c.name} note={c.note} />
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function toProductChoices(products: BuilderProduct[], locale: LocaleCode): Choice[] {
    return products.map((p) => ({
        id: p.id,
        name: p.name,
        image_url: p.image_url,
        // A section may legitimately point at a hidden product; say so rather
        // than leaving the merchant to wonder why it never appears.
        note: p.is_visible === false ? tx(STRINGS.picker.hidden_product, locale) : undefined,
    }));
}

function toCategoryChoices(categories: BuilderCategory[], locale: LocaleCode): Choice[] {
    return categories.map((c) => ({
        id: c.id,
        name: c.name,
        image_url: c.image_url,
        note: c.in_store ? undefined : tx(STRINGS.picker.hidden_product, locale),
    }));
}

/* ─────────────────────────────────────────────────────────────────── */
/* Single-value picker                                                  */
/* ─────────────────────────────────────────────────────────────────── */

export function SinglePicker({
    label,
    value,
    onChange,
    choices,
    placeholder,
    locale,
    testId,
}: {
    label: string;
    value: string | undefined;
    onChange: (next: string | undefined) => void;
    choices: Choice[];
    placeholder: string;
    locale: LocaleCode;
    testId?: string;
}): ReactElement {
    const [open, setOpen] = useState(false);
    const selected = choices.find((c) => c.id === value);

    return (
        <div className="space-y-1">
            <Label>{label}</Label>
            <div className="relative">
                <button
                    type="button"
                    data-testid={testId}
                    onClick={() => setOpen((o) => !o)}
                    aria-expanded={open}
                    className={cn(FIELD_CLS, "flex items-center justify-between gap-2 text-left")}
                >
                    {selected ? (
                        <ResourceRow image={selected.image_url} name={selected.name} note={selected.note} />
                    ) : value ? (
                        // The stored id no longer resolves — show the raw value
                        // rather than an empty box that looks like "unset".
                        <ResourceRow name={value} note={tx(STRINGS.picker.missing, locale)} muted />
                    ) : (
                        <span className="text-muted-foreground">{placeholder}</span>
                    )}
                    <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
                {value && (
                    <button
                        type="button"
                        onClick={() => onChange(undefined)}
                        aria-label={tx(STRINGS.auto_form.clear, locale)}
                        className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                )}
                {open && (
                    <div className="absolute z-20 mt-1 w-full">
                        <ChoiceList
                            choices={choices}
                            locale={locale}
                            onPick={(id) => {
                                onChange(id);
                                setOpen(false);
                            }}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Multi-value picker                                                   */
/* ─────────────────────────────────────────────────────────────────── */

export function MultiPicker({
    label,
    value,
    onChange,
    choices,
    max,
    placeholder,
    locale,
    testId,
}: {
    label: string;
    value: string[] | undefined;
    onChange: (next: string[]) => void;
    choices: Choice[];
    /** The most the section takes. */
    max?: number;
    placeholder: string;
    locale: LocaleCode;
    testId?: string;
}): ReactElement {
    const [open, setOpen] = useState(false);
    const ids = value ?? [];
    const full = max !== undefined && ids.length >= max;
    const selectedSet = useMemo(() => new Set(ids), [ids]);

    // Order matters: these lists drive display order on the storefront.
    const move = (from: number, to: number) => {
        if (to < 0 || to >= ids.length) return;
        const next = [...ids];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item);
        onChange(next);
    };

    return (
        <div className="space-y-1">
            <Label>
                {label}
                {max !== undefined && ` (${tFormat(STRINGS.auto_form.count_of, locale, { count: ids.length, max })})`}
            </Label>
            <ul className="space-y-1">
                {ids.length === 0 && (
                    <li className="rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
                        {tx(STRINGS.picker.none_selected, locale)}
                    </li>
                )}
                {ids.map((id, i) => {
                    const c = choices.find((x) => x.id === id);
                    return (
                        <li
                            key={`${id}-${i}`}
                            className="flex items-center gap-1 rounded-lg border border-border bg-background px-2 py-1.5"
                        >
                            <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <div className="min-w-0 flex-1 text-sm">
                                {c ? (
                                    <ResourceRow image={c.image_url} name={c.name} note={c.note} />
                                ) : (
                                    <ResourceRow image={null} name={id} note={tx(STRINGS.picker.missing, locale)} muted />
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => move(i, i - 1)}
                                disabled={i === 0}
                                aria-label={tx(STRINGS.auto_form.move_up, locale)}
                                className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                            >
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                onClick={() => move(i, i + 1)}
                                disabled={i === ids.length - 1}
                                aria-label={tx(STRINGS.auto_form.move_down, locale)}
                                className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                            >
                                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                onClick={() => onChange(ids.filter((_, j) => j !== i))}
                                aria-label={tx(STRINGS.auto_form.remove_item, locale)}
                                className="rounded p-1 text-muted-foreground hover:text-foreground"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </li>
                    );
                })}
            </ul>
            <div className="relative">
                {full ? (
                    <p className="pt-1 text-left! text-[11px] leading-relaxed text-muted-foreground">
                        {tx(STRINGS.auto_form.list_full, locale)}
                    </p>
                ) : (
                    <button
                        type="button"
                        data-testid={testId}
                        onClick={() => setOpen((o) => !o)}
                        aria-expanded={open}
                        className="mt-1 inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-1 text-xs font-semibold hover:bg-muted"
                    >
                        {placeholder}
                    </button>
                )}
                {open && !full && (
                    <div className="absolute z-20 mt-1 w-full">
                        <ChoiceList
                            choices={choices}
                            locale={locale}
                            exclude={selectedSet}
                            onPick={(id) => {
                                onChange([...ids, id]);
                                setOpen(false);
                            }}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Field-level wrappers                                                 */
/* ─────────────────────────────────────────────────────────────────── */

export function ProductPickerField(props: {
    label: string;
    value: unknown;
    onChange: (next: unknown) => void;
    multiple: boolean;
    max?: number;
    locale: LocaleCode;
    testId?: string;
}): ReactElement {
    const { data: products = [] } = useBuilderProducts();
    const choices = useMemo(() => toProductChoices(products, props.locale), [products, props.locale]);

    if (props.multiple) {
        return (
            <MultiPicker
                label={props.label}
                value={Array.isArray(props.value) ? (props.value as string[]) : []}
                onChange={props.onChange}
                choices={choices}
                max={props.max}
                placeholder={tx(STRINGS.picker.choose_products, props.locale)}
                locale={props.locale}
                testId={props.testId}
            />
        );
    }
    return (
        <SinglePicker
            label={props.label}
            value={typeof props.value === "string" ? props.value : undefined}
            onChange={props.onChange}
            choices={choices}
            placeholder={tx(STRINGS.picker.choose_product, props.locale)}
            locale={props.locale}
            testId={props.testId}
        />
    );
}

export function CategoryPickerField(props: {
    label: string;
    value: unknown;
    onChange: (next: unknown) => void;
    multiple: boolean;
    max?: number;
    /** `slug` fields store the slug; id fields store the id. */
    stores: "id" | "slug";
    locale: LocaleCode;
    testId?: string;
}): ReactElement {
    const { data: categories = [] } = useBuilderCategories();
    const choices = useMemo(() => toCategoryChoices(categories, props.locale), [categories, props.locale]);

    if (props.multiple) {
        const stored = Array.isArray(props.value) ? (props.value as string[]) : [];
        // Slug-valued list (e.g. `category_slugs`): show the categories by
        // name, store slugs. A slug with no matching category stays as-is
        // (the picker flags it as missing) so nothing is silently dropped.
        const ids =
            props.stores === "slug"
                ? stored.map((slug) => categories.find((c) => c.slug === slug)?.id ?? slug)
                : stored;
        return (
            <MultiPicker
                label={props.label}
                value={ids}
                onChange={(next) =>
                    props.onChange(
                        props.stores === "slug"
                            ? next.map((id) => categories.find((c) => c.id === id)?.slug ?? id)
                            : next,
                    )
                }
                choices={choices}
                max={props.max}
                placeholder={tx(STRINGS.picker.choose_categories, props.locale)}
                locale={props.locale}
                testId={props.testId}
            />
        );
    }

    // Slug-valued field: present ids in the list, store the slug.
    const bySlug = categories.find((c) => c.slug === props.value);
    return (
        <SinglePicker
            label={props.label}
            value={props.stores === "slug" ? bySlug?.id : (props.value as string | undefined)}
            onChange={(id) => {
                if (props.stores !== "slug") return props.onChange(id);
                const cat = categories.find((c) => c.id === id);
                props.onChange(cat?.slug ?? undefined);
            }}
            choices={choices}
            placeholder={tx(STRINGS.picker.choose_category, props.locale)}
            locale={props.locale}
            testId={props.testId}
        />
    );
}

export function AttributePickerField(props: {
    label: string;
    value: unknown;
    onChange: (next: unknown) => void;
    multiple: boolean;
    max?: number;
    locale: LocaleCode;
    testId?: string;
}): ReactElement {
    const { data: defs = [] } = useBuilderAttributes();
    // Sections store the attribute KEY, not its id — the key is stable,
    // readable in a config diff, and survives an attribute being recreated.
    const choices = useMemo<Choice[]>(() => {
        const named = defs.map((d) => ({
            id: d.key,
            name: (props.locale === "ar" ? d.name_i18n.ar ?? d.name_i18n.en : d.name_i18n.en ?? d.name_i18n.ar) ?? d.key,
        }));
        // The key is said only to tell two of one name apart.
        return named.map((c) => ({ ...c, note: named.some((other) => other !== c && other.name === c.name) ? c.id : undefined }));
    }, [defs, props.locale]);

    if (props.multiple) {
        return (
            <MultiPicker
                label={props.label}
                value={Array.isArray(props.value) ? (props.value as string[]) : []}
                onChange={props.onChange}
                choices={choices}
                max={props.max}
                placeholder={tx(STRINGS.picker.choose_attributes, props.locale)}
                locale={props.locale}
                testId={props.testId}
            />
        );
    }
    return (
        <SinglePicker
            label={props.label}
            value={typeof props.value === "string" ? props.value : undefined}
            onChange={props.onChange}
            choices={choices}
            placeholder={tx(STRINGS.picker.choose_attribute, props.locale)}
            locale={props.locale}
            testId={props.testId}
        />
    );
}

const TARGET_KINDS: LinkTargetKind[] = ["page", "custom_page", "category", "product", "section", "external"];

/** `<select>` sentinel for "a store path the page list does not name". */
const OTHER_PATH = "__other_path__";

interface LinkOption {
    value: string;
    label: string;
}

/**
 * Options for a stored slug, plus the stored one itself when it no longer
 * matches anything — so the select shows what is saved instead of an
 * empty box that reads as "unset".
 */
function withStored(options: LinkOption[], stored: string, missingNote: string): LinkOption[] {
    if (!stored || options.some((o) => o.value === stored)) return options;
    return [...options, { value: stored, label: `${stored} — ${missingNote}` }];
}

function hasSlug<T extends { slug: string | null }>(row: T): row is T & { slug: string } {
    return typeof row.slug === "string" && row.slug.length > 0;
}

export function LinkPickerField({
    label,
    value,
    onChange,
    only,
    locale,
    testId,
}: {
    label: string;
    value: unknown;
    onChange: (next: unknown) => void;
    /** The one kind of place the section reads this link for (a part of a setup is a category). */
    only?: LinkTargetKind;
    locale: LocaleCode;
    testId?: string;
}): ReactElement {
    const href = typeof value === "string" ? value : "";
    const stored = classifyHref(href);
    const { data: products = [] } = useBuilderProducts();
    const { data: categories = [] } = useBuilderCategories();
    const customPages = useEditorCustomPages();
    const anchors = useEditorPageAnchors();

    // The destination kind is the merchant's choice, held here — not
    // re-derived from the stored href. Pressing "A category" on an empty
    // link must open the category list even though "" still classifies
    // as a page. Nothing is written until a destination is chosen.
    const [chosenKind, setKind] = useState<LinkTargetKind>(stored.kind);
    const kind = only ?? chosenKind;
    const unlistedPath = (k: LinkTargetKind, v: string) => k === "page" && v !== "" && !isLinkPagePath(v);
    const [otherPath, setOtherPath] = useState(() => unlistedPath(stored.kind, stored.value));
    // The last value this picker wrote. A prop change that is NOT our own
    // write (undo, another section selected) re-opens the picker on the
    // new value; our own write never moves the kind, so typing "/" into
    // the web-address box doesn't swap it for the page list mid-keystroke.
    const [written, setWritten] = useState<string | null>(null);
    const [seen, setSeen] = useState(href);
    if (href !== seen) {
        setSeen(href);
        if (href !== written) {
            setKind(stored.kind);
            setOtherPath(unlistedPath(stored.kind, stored.value));
        }
    }
    const write = (next: string) => {
        setWritten(next);
        onChange(next);
    };
    /** The stored value as this kind reads it; empty when it is another kind's. */
    const valueFor = (k: LinkTargetKind) => (stored.kind === k ? stored.value : "");
    /** Free-text boxes show exactly what was typed, whatever it classifies as. */
    const typedFor = (k: LinkTargetKind) => (stored.kind === k || href === written ? href : "");

    const kindLabel: Record<LinkTargetKind, string> = {
        page: tx(STRINGS.picker.target_page, locale),
        custom_page: tx(STRINGS.picker.target_custom_page, locale),
        category: tx(STRINGS.picker.target_category, locale),
        product: tx(STRINGS.picker.target_product, locale),
        section: tx(STRINGS.picker.target_section, locale),
        external: tx(STRINGS.picker.target_external, locale),
    };
    // A section of the page is a place to go only when the page has one.
    const kinds = TARGET_KINDS.filter((k) => k !== "section" || anchors.length > 0 || stored.kind === "section");

    const pageLabel = (key: string) =>
        tx(
            (STRINGS.picker as Record<string, { en: string; ar: string; ku: string }>)[`page_${key}`] ??
                STRINGS.picker.target_page,
            locale,
        );
    const missing = tx(STRINGS.picker.missing, locale);

    const customPageOptions = withStored(
        customPages.map((p) => ({
            value: p.slug,
            label: `${resolveI18n(p.title, locale) || p.slug}${p.hidden ? ` — ${tx(STRINGS.picker.hidden_page, locale)}` : ""}`,
        })),
        valueFor("custom_page"),
        missing,
    );
    const categoryOptions = withStored(
        categories.filter(hasSlug).map((c) => ({ value: c.slug, label: c.name })),
        valueFor("category"),
        missing,
    );
    const productOptions = withStored(
        products.filter(hasSlug).map((p) => ({ value: p.slug, label: p.name })),
        valueFor("product"),
        missing,
    );

    const anchorOptions = withStored(
        anchors.map((a) => ({ value: a.anchor, label: a.name })),
        valueFor("section"),
        tx(STRINGS.picker.section_missing, locale),
    );

    const slugSelect = (k: "custom_page" | "category" | "product" | "section", options: LinkOption[], placeholder: string) => (
        <select
            data-testid={testId}
            className={FIELD_CLS}
            value={valueFor(k)}
            onChange={(e) => write(buildHref(k, e.target.value))}
            aria-label={label}
        >
            <option value="">{placeholder}</option>
            {options.map((o) => (
                <option key={o.value} value={o.value}>
                    {o.label}
                </option>
            ))}
        </select>
    );

    return (
        <div className="space-y-1.5">
            <Label>{label}</Label>
            {!only && (
                <div className="flex flex-wrap gap-1" role="group" aria-label={tx(STRINGS.picker.link_to, locale)}>
                    {kinds.map((k) => (
                        <button
                            key={k}
                            type="button"
                            aria-pressed={kind === k}
                            // Choosing a kind writes nothing: the stored link stays
                            // until a destination of the new kind is picked, so
                            // looking at another kind never loses a working link.
                            onClick={() => setKind(k)}
                            className={cn(
                                "rounded-md border px-2 py-1 text-xs",
                                kind === k
                                    ? "border-foreground bg-foreground text-background"
                                    : "border-border hover:bg-muted",
                            )}
                        >
                            {kindLabel[k]}
                        </button>
                    ))}
                </div>
            )}

            {kind === "page" && (
                <>
                    <select
                        data-testid={testId}
                        className={FIELD_CLS}
                        value={otherPath ? OTHER_PATH : valueFor("page")}
                        onChange={(e) => {
                            if (e.target.value === OTHER_PATH) {
                                setOtherPath(true);
                                return;
                            }
                            setOtherPath(false);
                            write(e.target.value);
                        }}
                        aria-label={label}
                    >
                        <option value="">{tx(STRINGS.picker.none_selected, locale)}</option>
                        {LINK_PAGES.map((p) => (
                            <option key={p.path} value={p.path}>
                                {pageLabel(p.labelKey)}
                            </option>
                        ))}
                        <option value={OTHER_PATH}>{tx(STRINGS.picker.page_other, locale)}</option>
                    </select>
                    {otherPath && (
                        <input
                            data-testid={testId ? `${testId}-path` : undefined}
                            className={FIELD_CLS}
                            // A path / URL reads left to right even in Arabic.
                            dir="ltr"
                            value={typedFor("page")}
                            onChange={(e) => write(e.target.value)}
                            placeholder={tx(STRINGS.picker.page_other_placeholder, locale)}
                            aria-label={tx(STRINGS.picker.page_other_label, locale)}
                        />
                    )}
                </>
            )}

            {kind === "custom_page" &&
                (customPageOptions.length > 0 ? (
                    slugSelect("custom_page", customPageOptions, tx(STRINGS.picker.choose_custom_page, locale))
                ) : (
                    <p className="text-xs text-muted-foreground">{tx(STRINGS.picker.no_custom_pages, locale)}</p>
                ))}

            {kind === "category" && slugSelect("category", categoryOptions, tx(STRINGS.picker.choose_category, locale))}

            {kind === "product" && slugSelect("product", productOptions, tx(STRINGS.picker.choose_product, locale))}

            {kind === "section" && slugSelect("section", anchorOptions, tx(STRINGS.picker.choose_section, locale))}

            {kind === "external" && (
                <input
                    data-testid={testId}
                    className={FIELD_CLS}
                    dir="ltr"
                    value={typedFor("external")}
                    onChange={(e) => write(e.target.value)}
                    placeholder={tx(STRINGS.picker.external_placeholder, locale)}
                    aria-label={label}
                />
            )}

            {/* Only while the owner is switching to a new kind of target
                (nothing picked yet) does the old link still apply — say so. */}
            {href && !only && kind !== stored.kind && (
                <p className="text-[11px] text-muted-foreground">
                    {tx(STRINGS.picker.still_opens, locale)}{" "}
                    <bdi dir="ltr">{href}</bdi>
                </p>
            )}
        </div>
    );
}
