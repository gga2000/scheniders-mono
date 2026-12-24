"use client";

// =====================================================================
// Section picker — Schneiders Builder v2
// =====================================================================
// Modal overlay launched from the section list panel's "+ Add" button.
// Lists every section in the editor manifest, lets the merchant filter
// by category + search, and seeds a fresh `SectionInstance` from
// `defaultProps` when they click a card.
//
// Sections whose `valid_on` does NOT include the current page are
// rendered greyed out and are click-disabled, so the merchant gets a
// visual signal without us silently filtering them.
// =====================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { useModalFocus } from "@scheniders/ui/focus-return";
import {
    BookOpen,
    Bookmark,
    CalendarDays,
    Clapperboard,
    FileText,
    Image as ImageIcon,
    LayoutGrid,
    Package,
    Plus,
    Search,
    ShieldCheck,
    ShoppingBag,
    TicketPercent,
    Trash2,
    Truck,
    X,
    type LucideIcon,
} from "lucide-react";

/** localStorage key for the "recently used sections" shelf (B4). */
const RECENT_SECTIONS_KEY = "schneiders.builder.recent_sections";
import { useDraggable } from "@dnd-kit/core";
import type { PageId, SectionInstance } from "@scheniders/shared";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@scheniders/ui";
import { cn } from "@/lib/utils";
import {
    SECTIONS_MANIFEST,
    SECTION_CATEGORIES,
    sectionCategoryLabel,
    sectionDisplayDescription,
    sectionDisplayName,
    type SectionCategory,
    type SectionManifestEntry,
} from "@/lib/sections-manifest";
import {
    instantiatePreset,
    type SectionPresetRow,
} from "@/lib/section-presets-util";
import { STRINGS, t, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { useEditorMode } from "@/lib/editor-mode-context";
import { useLanguage } from "@/hooks/use-language";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanLockedRow } from "@/components/plans/plan-gate";
import { PlanBadge } from "@/components/plans/plan-badge";
import { SectionPictures, usePictureState } from "./section-pictures";
import type { StorePreviewSource } from "./setting-customer-view";
import { isPagePart, sectionNeedsLibrary, START_SECTION_TYPES } from "./setting-plan";

/* ─────────────────────────────────────────────────────────────────── */
/* Public API                                                           */
/* ─────────────────────────────────────────────────────────────────── */

export interface SectionPickerProps {
    open: boolean;
    onClose: () => void;
    /** Page currently being edited — used for valid_on greying. */
    pageId: PageId;
    /** Human label for the page — shown in the header. */
    pageLabel?: string;
    /** Storefront origin used to resolve thumbnail paths. */
    storefrontUrl?: string;
    /** The shop's preview, for pictures in its own look. Omitted: the
     *  library's drawings. */
    preview?: StorePreviewSource;
    /** Called with the freshly-built instance when a valid card is clicked. */
    onAdd: (instance: SectionInstance) => void;
    /** Override the manifest for tests / future codegen integration. */
    manifestOverride?: SectionManifestEntry[];
    /** Tenant-owned section presets (loaded by the parent via useSectionPresets). */
    presets?: SectionPresetRow[];
    /** Called when the merchant clicks the trash icon on a preset. */
    onDeletePreset?: (id: string) => void;
    /**
     * Section types already on the store (setting-plan sectionTypesInUse).
     * On Start they stay addable beside the 20 basic ones; the rest of the
     * library shows locked and opens the upgrade panel.
     */
    typesInUse?: ReadonlySet<string>;
}

const NO_TYPES: ReadonlySet<string> = new Set();

/* ─────────────────────────────────────────────────────────────────── */
/* Helpers                                                              */
/* ─────────────────────────────────────────────────────────────────── */

type CategoryFilter = "all" | SectionCategory;
type PickerTab = "library" | "presets";

function buildThumbnailSrc(thumbnail: string, storefrontUrl: string | undefined): string {
    if (!storefrontUrl) return thumbnail;
    try {
        const parsed = new URL(storefrontUrl);
        return `${parsed.origin}${thumbnail}`;
    } catch {
        // Treat as a bare origin string.
        return `${storefrontUrl.replace(/\/$/, "")}${thumbnail}`;
    }
}

function cryptoRandomId(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `sec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildInstance(entry: SectionManifestEntry): SectionInstance {
    return {
        id: cryptoRandomId(),
        type: entry.type,
        enabled: true,
        base: JSON.parse(JSON.stringify(entry.defaultProps)) as Record<string, unknown>,
        label: "",
    };
}

/** Tinted-badge class for a category (sets only bg+color, composes with
 *  Tailwind radius/padding utilities — see `.sb-tile--*` in globals.css). */
function categoryTintClass(category: SectionCategory): string {
    return `sb-tile--${category}`;
}

const CATEGORY_ICON: Record<SectionCategory, LucideIcon> = {
    hero: ImageIcon,
    products: ShoppingBag,
    trust: ShieldCheck,
    story: BookOpen,
    content: LayoutGrid,
    conversion: TicketPercent,
    page: FileText,
};

/** Sections that have nothing to draw until the shop sets something up. */
const EMPTY_SECTION_ICON: Record<string, LucideIcon> = {
    article_index: BookOpen,
    video_block: Clapperboard,
    product_bundles: Package,
    box_builder: Package,
    delivery_when: Truck,
    booking_slots: CalendarDays,
    booking_info: CalendarDays,
    booking_bar: CalendarDays,
};

/* ─────────────────────────────────────────────────────────────────── */
/* Picker                                                               */
/* ─────────────────────────────────────────────────────────────────── */

/**
 * S3-04 (Simple): near-duplicate flavors of the same idea present as
 * separate first-class decisions ("what's the difference between 4
 * heroes?"). Simple shows one card per idea — the primary flavor —
 * and Advanced keeps the full flat library.
 */
const SIMPLE_HIDDEN_FLAVORS = new Set<string>([
    // heroes — hero_image is the primary
    "hero_split",
    "hero_marquee",
    "hero_video",
    // scrolling ticker — announcement_bar is the primary
    "marquee_strip",
    // CTA bars — cta_banner is the primary
    "sticky_cta_bar",
]);

export function SectionPicker(props: SectionPickerProps): React.ReactElement | null {
    const {
        open,
        onClose,
        pageId,
        pageLabel,
        storefrontUrl,
        preview,
        onAdd,
        manifestOverride,
        presets,
        onDeletePreset,
        typesInUse = NO_TYPES,
    } = props;
    const modalRef = useModalFocus<HTMLElement>(open);

    const locale = useEditorLocale();
    const { mode, setMode } = useEditorMode();
    const manifest = manifestOverride ?? SECTIONS_MANIFEST;
    // Start adds 20 basic sections (plans phase 2, round 4); the others
    // show with their plan and open the upgrade panel instead of adding.
    const { t: tPlan } = useLanguage();
    const library = usePlanFeature("store.sections").allowed;
    const showUpgrade = useUpgradeStore((s) => s.show);
    const isLocked = useCallback(
        (entry: Pick<SectionManifestEntry, "type" | "category">): boolean =>
            !library && sectionNeedsLibrary(entry, typesInUse),
        [library, typesInUse],
    );
    const libraryTotal = useMemo(
        () => manifest.filter((e) => e.valid_on.length > 0 && !isPagePart(e)).length,
        [manifest],
    );

    const [query, setQuery] = useState<string>("");
    const [category, setCategory] = useState<CategoryFilter>("all");
    const [tab, setTab] = useState<PickerTab>("library");

    // B4: "recently used" shelf. Persisted per browser (device-level is
    // fine — it's a convenience, not data).
    const [recentTypes, setRecentTypes] = useState<string[]>([]);
    useEffect(() => {
        if (!open || typeof window === "undefined") return;
        try {
            const raw = window.localStorage.getItem(RECENT_SECTIONS_KEY);
            const parsed: unknown = raw ? JSON.parse(raw) : [];
            setRecentTypes(
                Array.isArray(parsed)
                    ? parsed.filter((x): x is string => typeof x === "string")
                    : [],
            );
        } catch {
            setRecentTypes([]);
        }
    }, [open]);
    const recordRecent = useCallback((type: string): void => {
        setRecentTypes((prev) => {
            const next = [type, ...prev.filter((t2) => t2 !== type)].slice(0, 6);
            try {
                if (typeof window !== "undefined") {
                    window.localStorage.setItem(
                        RECENT_SECTIONS_KEY,
                        JSON.stringify(next),
                    );
                }
            } catch {
                /* ignore */
            }
            return next;
        });
    }, []);

    // Reset filters whenever the picker is opened.
    useEffect(() => {
        if (open) {
            setQuery("");
            setCategory("all");
            setTab("library");
        }
    }, [open]);

    // Close on Escape.
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent): void => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    /** Categories that have at least one entry — only those get chips. */
    const visibleCategories = useMemo<SectionCategory[]>(() => {
        const present = new Set<SectionCategory>();
        for (const entry of manifest) present.add(entry.category);
        return SECTION_CATEGORIES.filter((c) => present.has(c));
    }, [manifest]);

    const filtered = useMemo<SectionManifestEntry[]>(() => {
        const q = query.trim().toLowerCase();
        return manifest.filter((entry) => {
            // Global chrome (valid_on: []) like site_header/site_footer isn't
            // addable per-page — exclude it from the picker instead of showing
            // a permanently-disabled card on every page. (BUG/B6)
            if (entry.valid_on.length === 0) return false;
            // S3-04 (Simple): a first-timer reads only what she can use —
            // invalid-for-this-page cards and near-duplicate flavors are
            // hidden. Advanced keeps the full greyed taxonomy.
            if (mode === "simple") {
                if (!entry.valid_on.includes(pageId)) return false;
                if (SIMPLE_HIDDEN_FLAVORS.has(entry.type)) return false;
            }
            if (category !== "all" && entry.category !== category) return false;
            if (!q) return true;
            // Search across English AND the active locale so an Arabic
            // merchant can type either "hero" or "غلاف" and find it.
            const name = entry.name.en.toLowerCase();
            const desc = entry.description.en.toLowerCase();
            const nameLocalized = sectionDisplayName(entry, locale).toLowerCase();
            const descLocalized = sectionDisplayDescription(entry, locale).toLowerCase();
            return (
                name.includes(q) ||
                desc.includes(q) ||
                nameLocalized.includes(q) ||
                descLocalized.includes(q) ||
                entry.type.includes(q)
            );
        });
    }, [manifest, category, query, locale, mode, pageId]);

    if (!open) return null;

    return (
        <div
            data-testid="section-picker"
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-label={t(STRINGS.section_picker.title_default, locale)}
            className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 backdrop-blur-sm lg:items-center lg:p-4"
        >
            {/* Backdrop click closes */}
            <button
                type="button"
                aria-hidden="true"
                tabIndex={-1}
                onClick={onClose}
                data-testid="section-picker-backdrop"
                className="absolute inset-0 cursor-default"
            />

            {/* Card — full-screen on mobile, centered modal on desktop */}
            <div
                className="relative z-10 flex h-full max-h-screen w-full flex-col overflow-hidden border-(--card-border) bg-(--card-bg) shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)] lg:h-auto lg:max-h-[85vh] lg:max-w-5xl lg:rounded-2xl lg:border"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-start justify-between gap-3 border-b border-(--card-border) px-5 py-4">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                            aria-hidden="true"
                            className="sb-tile sb-tile--products flex h-9 w-9 shrink-0"
                        >
                            <Plus className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <h2 className="truncate text-base font-semibold tracking-tight">
                                {pageLabel
                                    ? tFormat(STRINGS.section_picker.title_with_page, locale, { page: pageLabel })
                                    : t(STRINGS.section_picker.title_default, locale)}
                            </h2>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                {t(STRINGS.section_picker.subtitle, locale)}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t(STRINGS.section_picker.close, locale)}
                        data-testid="section-picker-close"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>

                {/* Tab strip — Library / Saved presets */}
                <div
                    data-testid="section-picker-tabs"
                    className="border-b border-(--card-border) px-5 py-3"
                >
                    <div className="inline-flex items-center gap-0.5 rounded-full border border-(--card-border) bg-(--background-soft) p-1">
                        <PickerTabBtn
                            label={t(STRINGS.section_picker.tab_library, locale)}
                            active={tab === "library"}
                            onClick={() => setTab("library")}
                            testId="section-picker-tab-library"
                        />
                        <PickerTabBtn
                            label={
                                presets?.length
                                    ? tFormat(STRINGS.section_picker.tab_presets, locale, { count: presets.length })
                                    : t(STRINGS.section_picker.tab_presets_zero, locale)
                            }
                            active={tab === "presets"}
                            onClick={() => setTab("presets")}
                            testId="section-picker-tab-presets"
                        />
                    </div>
                </div>

                {tab === "library" ? (
                <>
                {/* Search + category chips */}
                <div className="flex flex-col gap-2.5 border-b border-(--card-border) px-5 py-3.5">
                    <div className="relative">
                        <Search
                            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden="true"
                        />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t(STRINGS.section_picker.search_placeholder, locale)}
                            data-testid="section-picker-search"
                            aria-label={t(STRINGS.section_picker.search_placeholder, locale)}
                            className="h-10 w-full rounded-xl border border-(--card-border) bg-(--background-soft) pl-9 pr-3 text-sm outline-none transition-shadow focus:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/25"
                        />
                    </div>
                    <div
                        data-testid="section-picker-categories"
                        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:flex-wrap lg:overflow-x-visible"
                    >
                        <CategoryChip
                            label={t(STRINGS.section_picker.category_all, locale)}
                            active={category === "all"}
                            onClick={() => setCategory("all")}
                            testId="section-picker-chip-all"
                        />
                        {visibleCategories.map((c) => (
                            <CategoryChip
                                key={c}
                                label={sectionCategoryLabel(c, locale)}
                                active={category === c}
                                onClick={() => setCategory(c)}
                                testId={`section-picker-chip-${c}`}
                            />
                        ))}
                    </div>
                </div>

                {/* Grid body */}
                <div className="flex-1 overflow-y-auto p-4">
                    {filtered.length === 0 ? (
                        <div
                            data-testid="section-picker-empty"
                            className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-(--card-border) px-4 py-12 text-center"
                        >
                            <p className="text-sm text-foreground/80">
                                {t(STRINGS.section_picker.empty_search, locale)}
                            </p>
                        </div>
                    ) : (
                        <SectionPictures source={preview} locale={locale} watch={filtered}>
                        {!library && (
                            <PlanLockedRow
                                feature="store.sections"
                                body={tPlan("gate.store.sections.row", {
                                    count: START_SECTION_TYPES.size,
                                    total: libraryTotal,
                                })}
                                className="mb-4"
                            />
                        )}
                        {/* B4: recently-used shelf — only unfiltered view,
                            only types valid on THIS page. */}
                        {!query && category === "all" && (() => {
                            const recents = recentTypes
                                .map((type) => manifest.find((e) => e.type === type))
                                .filter(
                                    (e): e is SectionManifestEntry =>
                                        !!e &&
                                        e.valid_on.includes(pageId) &&
                                        (mode !== "simple" ||
                                            !SIMPLE_HIDDEN_FLAVORS.has(e.type)),
                                )
                                .slice(0, 3);
                            if (recents.length === 0) return null;
                            return (
                                <div className="mb-4" data-testid="section-picker-recents">
                                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                        {t(STRINGS.section_picker.recent_heading, locale)}
                                    </h3>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                        {recents.map((entry) => (
                                            <SectionCard
                                                key={`recent-${entry.type}`}
                                                entry={entry}
                                                valid
                                                locked={isLocked(entry)}
                                                testIdPrefix="section-picker-recent"
                                                storefrontUrl={storefrontUrl}
                                                locale={locale}
                                                onPick={() => {
                                                    if (isLocked(entry)) {
                                                        showUpgrade("store.sections");
                                                        return;
                                                    }
                                                    recordRecent(entry.type);
                                                    onAdd(buildInstance(entry));
                                                    onClose();
                                                }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            );
                        })()}
                        <div
                            data-testid="section-picker-grid"
                            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
                        >
                            {filtered.map((entry) => {
                                const isValid = entry.valid_on.includes(pageId);
                                return (
                                    <SectionCard
                                        key={entry.type}
                                        entry={entry}
                                        valid={isValid}
                                        locked={isValid && isLocked(entry)}
                                        storefrontUrl={storefrontUrl}
                                        locale={locale}
                                        onPick={() => {
                                            if (!isValid) return;
                                            if (isLocked(entry)) {
                                                showUpgrade("store.sections");
                                                return;
                                            }
                                            recordRecent(entry.type);
                                            onAdd(buildInstance(entry));
                                            onClose();
                                        }}
                                    />
                                );
                            })}
                        </div>
                        </SectionPictures>
                    )}
                </div>
                </>
                ) : (
                    <div
                        data-testid="section-picker-presets-body"
                        className="flex-1 overflow-y-auto p-5"
                    >
                        {!presets || presets.length === 0 ? (
                            <div
                                data-testid="section-picker-presets-empty"
                                className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-(--card-border) px-4 py-12 text-center"
                            >
                                <Bookmark
                                    className="h-6 w-6 text-muted-foreground/60"
                                    aria-hidden="true"
                                />
                                <p className="text-sm font-semibold">
                                    {t(STRINGS.section_picker.presets_empty_title, locale)}
                                </p>
                                <p className="max-w-sm text-xs text-foreground/80">
                                    {t(mode === "simple" ? STRINGS.section_picker.presets_empty_hint_simple : STRINGS.section_picker.presets_empty_hint, locale)}
                                </p>
                                {mode === "simple" && (
                                    <button
                                        type="button"
                                        data-testid="section-picker-presets-go-advanced"
                                        onClick={() => setMode("advanced")}
                                        className="mt-1 inline-flex h-8 items-center rounded-lg border border-(--card-border) px-3 text-xs font-semibold text-foreground transition-colors hover:bg-black/5"
                                    >
                                        {t(STRINGS.section_picker.presets_go_advanced, locale)}
                                    </button>
                                )}
                            </div>
                        ) : (
                            <ul
                                data-testid="section-picker-presets-list"
                                className="flex flex-col gap-2"
                            >
                                {presets.map((p) => (
                                    <PresetRow
                                        key={p.id}
                                        preset={p}
                                        onPick={() => {
                                            const entry = manifest.find((e) => e.type === p.section_type);
                                            if (entry && isLocked(entry)) {
                                                showUpgrade("store.sections");
                                                return;
                                            }
                                            onAdd(instantiatePreset(p));
                                            onClose();
                                        }}
                                        onDelete={
                                            onDeletePreset
                                                ? () => onDeletePreset(p.id)
                                                : undefined
                                        }
                                    />
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Picker tab button                                                    */
/* ─────────────────────────────────────────────────────────────────── */

function PickerTabBtn({
    label,
    active,
    onClick,
    testId,
}: {
    label: string;
    active: boolean;
    onClick: () => void;
    testId: string;
}): React.ReactElement {
    return (
        <button
            type="button"
            data-testid={testId}
            onClick={onClick}
            aria-pressed={active}
            className={cn(
                "inline-flex h-7 items-center rounded-full px-3.5 text-xs font-semibold transition-all duration-150",
                active
                    ? "bg-(--card-bg) text-foreground shadow-(--card-shadow)"
                    : "text-muted-foreground hover:text-foreground",
            )}
        >
            {label}
        </button>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Preset row                                                           */
/* ─────────────────────────────────────────────────────────────────── */

function PresetRow({
    preset,
    onPick,
    onDelete,
}: {
    preset: SectionPresetRow;
    onPick: () => void;
    onDelete?: () => void;
}): React.ReactElement {
    const locale = useEditorLocale();
    const [confirmOpen, setConfirmOpen] = useState<boolean>(false);

    return (
        <li
            data-testid={`section-picker-preset-${preset.id}`}
            className="sb-row group relative flex items-center gap-2.5 rounded-xl border border-(--card-border) bg-(--card-bg) p-2.5 shadow-(--card-shadow)"
        >
            <span
                aria-hidden="true"
                className="sb-tile sb-tile--page flex h-9 w-9 shrink-0"
            >
                <Bookmark className="h-4 w-4" />
            </span>
            <button
                type="button"
                data-testid={`section-picker-preset-${preset.id}-pick`}
                onClick={onPick}
                className="flex min-w-0 flex-1 flex-col items-start text-left"
            >
                <span className="w-full truncate text-sm font-semibold text-foreground">
                    {preset.name}
                </span>
                <span className="text-[11px] text-muted-foreground">
                    {preset.section_type}
                </span>
            </button>
            {onDelete && (
                <>
                    <button
                        type="button"
                        aria-label={tFormat(STRINGS.section_picker.preset_delete_aria, locale, { name: preset.name })}
                        data-testid={`section-picker-preset-${preset.id}-delete`}
                        onClick={(e) => {
                            e.stopPropagation();
                            setConfirmOpen(true);
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 group-hover:opacity-100"
                    >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <Dialog
                        open={confirmOpen}
                        onOpenChange={(o) => !o && setConfirmOpen(false)}
                    >
                        <DialogContent
                            data-testid={`section-picker-preset-${preset.id}-confirm`}
                            className="md:max-w-md"
                        >
                            <DialogHeader>
                                <DialogTitle>{t(STRINGS.section_picker.preset_delete_title, locale)}</DialogTitle>
                                <DialogDescription>
                                    {tFormat(STRINGS.section_picker.preset_delete_body, locale, { name: preset.name })}
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                                <button
                                    type="button"
                                    onClick={() => setConfirmOpen(false)}
                                    data-testid={`section-picker-preset-${preset.id}-confirm-cancel`}
                                    className="inline-flex h-9 items-center justify-center rounded-md border border-(--card-border) bg-(--card-bg) px-3 text-sm font-medium text-foreground/80 hover:text-foreground"
                                >
                                    {t(STRINGS.section_picker.preset_delete_cancel, locale)}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setConfirmOpen(false);
                                        onDelete();
                                    }}
                                    data-testid={`section-picker-preset-${preset.id}-confirm-delete`}
                                    className="inline-flex h-9 items-center justify-center rounded-md bg-destructive px-3 text-sm font-semibold text-destructive-foreground hover:bg-destructive/90"
                                >
                                    {t(STRINGS.section_picker.preset_delete_yes, locale)}
                                </button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </>
            )}
        </li>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Category chip                                                        */
/* ─────────────────────────────────────────────────────────────────── */

function CategoryChip({
    label,
    active,
    onClick,
    testId,
}: {
    label: string;
    active: boolean;
    onClick: () => void;
    testId: string;
}): React.ReactElement {
    return (
        <button
            type="button"
            data-testid={testId}
            onClick={onClick}
            aria-pressed={active}
            className={cn(
                "inline-flex h-7 items-center rounded-full px-3 text-xs font-medium transition-all duration-150",
                active
                    ? "bg-primary text-primary-foreground shadow-(--card-shadow)"
                    : "border border-(--card-border) bg-(--background-soft) text-muted-foreground hover:border-(--border-hover) hover:text-foreground",
            )}
        >
            {label}
        </button>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Section card                                                         */
/* ─────────────────────────────────────────────────────────────────── */

function SectionCard({
    entry,
    valid,
    locked = false,
    storefrontUrl,
    locale,
    onPick,
    testIdPrefix = "section-picker-card",
}: {
    entry: SectionManifestEntry;
    valid: boolean;
    /** Valid here but not on the shop's plan: a click opens the upgrade panel, no drag. */
    locked?: boolean;
    storefrontUrl?: string;
    locale: import("@scheniders/shared").LocaleCode;
    onPick: () => void;
    /** Distinct prefix when the same entry renders twice (recents shelf). */
    testIdPrefix?: string;
}): React.ReactElement {
    const src = buildThumbnailSrc(entry.thumbnail, storefrontUrl);
    const pictureId = `${testIdPrefix}-${entry.type}`;
    const picture = usePictureState(pictureId);
    const EmptyIcon = EMPTY_SECTION_ICON[entry.type] ?? CATEGORY_ICON[entry.category];
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
        // Prefix keeps dnd ids unique when the recents shelf repeats a card.
        id: `${testIdPrefix}-drag-${entry.type}`,
        // Disabled and locked cards can't be dragged.
        disabled: !valid || locked,
        data: { manifestType: entry.type, sectionType: entry.type },
    });
    // dnd-kit emits `aria-disabled` in `attributes`; strip it so it
    // doesn't clash with the explicit `aria-disabled` we already pass.
    const {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars -- pulled out only to drop it from the spread
        ["aria-disabled"]: _ariaDisabledAttr,
        ...dndAttributes
    } = attributes as unknown as Record<string, unknown>;
    return (
        <button
            ref={setNodeRef}
            type="button"
            data-testid={`${testIdPrefix}-${entry.type}`}
            data-valid={valid ? "true" : "false"}
            data-locked={locked ? "true" : undefined}
            data-dragging={isDragging ? "true" : "false"}
            onClick={onPick}
            disabled={!valid}
            aria-disabled={!valid}
            title={
                valid
                    ? tFormat(STRINGS.section_picker.card_add_title, locale, {
                          name: sectionDisplayName(entry, locale),
                      })
                    : tFormat(STRINGS.section_picker.card_invalid_title, locale, {
                          name: sectionDisplayName(entry, locale),
                      })
            }
            {...listeners}
            {...dndAttributes}
            className={cn(
                "group relative flex flex-col overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg) text-left shadow-(--card-shadow) transition-all duration-150",
                valid
                    ? "cursor-pointer hover:border-(--border-hover) hover:shadow-(--card-shadow-hover)"
                    : "cursor-not-allowed opacity-50",
                isDragging && "opacity-70 outline-2 outline-primary/50",
            )}
        >
            {/* The real section is drawn over this spot (SectionPictures); the
                library's drawing stands in where it cannot be. */}
            <div
                data-section-picture-of={entry.type}
                data-picture-id={pictureId}
                data-dim={!valid}
                className={cn(
                    "aspect-[4/3] w-full overflow-hidden border-b border-(--card-border) bg-muted/30",
                    picture === "waiting" && "animate-pulse",
                )}
            >
                {picture === "none" ? (
                    <span className="flex h-full w-full items-center justify-center">
                        <span
                            className={cn(
                                "inline-flex h-16 w-16 items-center justify-center rounded-2xl",
                                categoryTintClass(entry.category),
                            )}
                        >
                            <EmptyIcon className="h-7 w-7" aria-hidden="true" />
                        </span>
                    </span>
                ) : picture === "library" ? (
                    <img
                        src={src}
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                            e.currentTarget.style.visibility = "hidden";
                        }}
                    />
                ) : null}
            </div>
            <div className="flex flex-1 flex-col gap-1 p-2.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-foreground">
                        {sectionDisplayName(entry, locale)}
                    </span>
                    <span
                        className={cn(
                            "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                            categoryTintClass(entry.category),
                        )}
                    >
                        {sectionCategoryLabel(entry.category, locale)}
                    </span>
                </div>
                <p className="line-clamp-2 text-xs text-muted-foreground">
                    {sectionDisplayDescription(entry, locale)}
                </p>
                {locked ? (
                    <div className="mt-1">
                        <PlanBadge plan="growth" />
                    </div>
                ) : valid ? (
                    // Over the picture, above the page that draws it.
                    <span
                        className="absolute right-2 top-2 z-10 inline-flex h-7 items-center gap-1 rounded-full bg-primary px-3 text-[11px] font-semibold text-primary-foreground opacity-0 shadow-(--card-shadow) transition-opacity group-hover:opacity-100"
                        data-testid={`${testIdPrefix}-${entry.type}-add`}
                    >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        {t(STRINGS.section_picker.add_chip, locale)}
                    </span>
                ) : (
                    <div className="mt-1">
                        <span className="inline-flex h-6 items-center rounded-full bg-black/5 px-2.5 text-[11px] font-medium text-muted-foreground">
                            {t(STRINGS.section_picker.not_for_page, locale)}
                        </span>
                    </div>
                )}
            </div>
        </button>
    );
}
