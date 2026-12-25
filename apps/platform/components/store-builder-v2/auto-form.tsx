"use client";

// =====================================================================
// AutoForm — schema-driven form renderer
// =====================================================================
// Walks a Zod schema and renders the appropriate editor controls so the
// merchant can edit a section's typed `base` props without us hand-
// coding a form per section. Recursive: objects nest, arrays repeat,
// I18nString objects route to <I18nStringInput />.
//
// Field shape detection lives in `inferField()` — each branch returns
// a small descriptor the renderer switches on. `.describe()` hints from
// the storefront schemas refine the default control choice (e.g.
// `.describe("image")` upgrades a plain string input into an uploader).
// =====================================================================

import {
    useCallback,
    useMemo,
    useState,
    type ReactElement,
} from "react";
import {
    ChevronDown,
    ChevronRight,
    RotateCcw,
    X,
} from "lucide-react";
import { z } from "zod";
import type { Breakpoint, LocaleCode, SectionInstance } from "@scheniders/shared";
import {
    FIELD_GROUPS_ORDER,
    getFieldGroupForMode,
    hasFieldGroups,
    isFieldVisible,
    type FieldGroup,
} from "@/lib/section-field-groups";
import { STRINGS, t as tx } from "@/lib/editor-i18n";
import { useResolvedEditorLocale } from "@/lib/editor-locale-context";
import { useEditorMode } from "@/lib/editor-mode-context";
import {
    isFieldEnabledBySiblings,
} from "@/lib/section-field-meta";
import { useShippedSettings } from "@/lib/editor-shipped-settings-context";
import { getManifestEntry } from "@/lib/sections-manifest";
import { isFieldRelevant } from "@/lib/section-field-visibility";
import { lookOf, withLook } from "@/lib/store-look";
import { toast } from "@/hooks/use-toast";
import {
    FieldRenderer,
    FormSectionContext,
    type FormSection,
    type RenderFieldAdornment,
} from "./auto-form-fields";
import { BreakpointAdornment } from "./auto-form-breakpoints";
import { isSystemField, orderTextStack, unwrap, type FieldShape } from "./auto-form-schema";

/* ─────────────────────────────────────────────────────────────────── */
/* Public API                                                           */
/* ─────────────────────────────────────────────────────────────────── */

export interface AutoFormProps<T> {
    schema: z.ZodType<T>;
    value: T;
    onChange: (next: T) => void;
    /** Path prefix used for labels (defaults to []). */
    labelPath?: string[];
    /** Tenant id — used by image-upload fields. Optional in tests. */
    tenantId?: string;
    /**
     * Active editor locale — forwarded to every I18nStringInput so that
     * the locale the user is currently previewing is the one expanded
     * by default. Defaults to "en".
     */
    activeLocale?: LocaleCode;
    /**
     * If provided AND a matching entry exists in `FIELD_GROUPS`, the
     * form renders three collapsible groups (Essentials/Style/Logic).
     * Otherwise it renders flat (back-compat for callers that don't
     * carry section-type context, e.g. variant override editors).
     */
    sectionType?: string;
    /**
     * Optional — when supplied alongside `onInstanceChange`, every
     * top-level scalar / i18n field gets a 3-icon "breakpoint adornment"
     * (mobile / tablet / desktop) next to its label. Clicking an icon
     * opens an inline override sub-form that writes through to a
     * `{kind:"breakpoint",values:[bp]}` shortcut variant on the section.
     */
    sectionInstance?: SectionInstance;
    onInstanceChange?: (next: SectionInstance) => void;
    /** Currently-active editor breakpoint — drives icon highlight. */
    activeBreakpoint?: Breakpoint;
    /**
     * Top-level fields the caller edits another way for now (a policy page
     * showing the text written from the shop's settings hides its heading
     * and body fields behind the review card). Applies to the grouped form,
     * which every registered section gets.
     */
    hiddenFields?: readonly string[];
}

export function AutoForm<T>(props: AutoFormProps<T>): ReactElement {
    const {
        schema,
        value,
        onChange,
        labelPath,
        tenantId,
        activeLocale,
        sectionType,
        sectionInstance,
        onInstanceChange,
        activeBreakpoint,
        hiddenFields,
    } = props;

    const { mode } = useEditorMode();
    const chromeLocale = useResolvedEditorLocale(activeLocale);

    // Build the per-top-level-field breakpoint adornment renderer.
    // Skipped (returns null) for callers that don't pass instance + active
    // breakpoint, so existing flat-render call sites stay byte-identical.
    // Simple mode never shows breakpoint adornments — per-device overrides
    // are an Advanced concern.
    const renderAdornment = useMemo<RenderFieldAdornment | undefined>(() => {
        if (mode !== "advanced") return undefined;
        if (!sectionInstance || !onInstanceChange || !activeBreakpoint) return undefined;
        return (fieldKey: string, fieldKind: FieldShape["kind"]) => (
            <BreakpointAdornment
                fieldKey={fieldKey}
                fieldKind={fieldKind}
                instance={sectionInstance}
                onInstanceChange={onInstanceChange}
                activeBreakpoint={activeBreakpoint}
            />
        );
    }, [mode, sectionInstance, onInstanceChange, activeBreakpoint]);

    // If the schema's root is a Zod object AND we have group metadata
    // for this section type, render grouped accordions. Otherwise fall
    // through to the existing flat renderer.
    const grouped = useMemo<GroupedRender | null>(() => {
        if (!sectionType || !hasFieldGroups(sectionType)) return null;
        const { schema: inner } = unwrap(schema as unknown as z.ZodType<unknown>);
        const def = (inner._def as { type?: string }).type;
        if (def !== "object") return null;
        const shape = (inner as unknown as { shape: Record<string, z.ZodType<unknown>> })
            .shape;
        const buckets: Record<FieldGroup, string[]> = {
            essential: [],
            style: [],
            logic: [],
        };
        for (const key of Object.keys(shape)) {
            // Fields only the platform writes, and those the caller edits
            // another way, get no control.
            if (isSystemField(shape[key]) || hiddenFields?.includes(key)) continue;
            // Simple mode drops logic-group fields (and per-section
            // overrides) entirely — the whole Logic accordion disappears
            // because its bucket stays empty.
            if (!isFieldVisible(mode, sectionType, key)) continue;
            buckets[getFieldGroupForMode(mode, sectionType, key)].push(key);
        }
        for (const g of Object.keys(buckets) as FieldGroup[]) {
            buckets[g] = orderTextStack(buckets[g]);
        }
        return { shape, buckets };
    }, [schema, sectionType, mode, hiddenFields]);

    // C2: section-level "Reset to default". Defaults come from the section's
    // own definition (zero drift via the manifest). Shown only when the current
    // props actually differ from the defaults. Reset is undoable (the caller
    // routes through setConfig), so no confirm dialog is needed.
    // The store's look is its design, not a setting of the section, so the
    // defaults wear it too.
    const look = lookOf(value as unknown as Record<string, unknown> | undefined);
    const sectionDefaults = useMemo<Record<string, unknown> | undefined>(() => {
        if (!sectionType) return undefined;
        const d = getManifestEntry(sectionType)?.defaultProps as
            | Record<string, unknown>
            | undefined;
        return d && look ? withLook(d, look) : d;
    }, [sectionType, look]);
    // What an unset on/off setting means right now: the defaults, plus any
    // the section derives from its other settings (`unsetReads`).
    const unsetValues = useMemo<Record<string, unknown> | undefined>(() => {
        if (!sectionType) return undefined;
        const derived = getManifestEntry(sectionType)?.unsetReads?.(value) as
            | Record<string, unknown>
            | undefined;
        return { ...sectionDefaults, ...derived };
    }, [sectionType, sectionDefaults, value]);
    // The section every field reads its own labels and help from, and its
    // fields the store reads by the shop's settings, for the notes under
    // them (FieldRenderer).
    const formSection = useMemo<FormSection | undefined>(
        () =>
            sectionType
                ? { type: sectionType, promiseFields: getManifestEntry(sectionType)?.promiseFields }
                : undefined,
        [sectionType],
    );
    const dirtyVsDefault = useMemo<boolean>(() => {
        if (!sectionDefaults) return false;
        try {
            return JSON.stringify(value) !== JSON.stringify(sectionDefaults);
        } catch {
            return false;
        }
    }, [sectionDefaults, value]);
    // A section the store's template placed goes back to what the template
    // ships, not to the definition's defaults.
    const shippedSettings = useShippedSettings();
    const [resetting, setResetting] = useState(false);
    // Clone so callers can't mutate the shared default.
    const putBack = (settings: Record<string, unknown> | undefined): void =>
        onChange(JSON.parse(JSON.stringify(settings)) as T);
    const reset = async (): Promise<void> => {
        if (!shippedSettings || !sectionInstance) {
            putBack(sectionDefaults);
            return;
        }
        setResetting(true);
        try {
            putBack((await shippedSettings(sectionInstance.id)) ?? sectionDefaults);
        } catch (err) {
            console.error("[auto-form] reset failed:", err);
            toast.error(tx(STRINGS.auto_form.reset_failed, chromeLocale));
        } finally {
            setResetting(false);
        }
    };
    const resetHeader =
        sectionDefaults && dirtyVsDefault ? (
            <div className="flex justify-end">
                <button
                    type="button"
                    data-testid="auto-form-reset-default"
                    title={tx(STRINGS.auto_form.reset_title, chromeLocale)}
                    onClick={() => void reset()}
                    disabled={resetting}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground disabled:opacity-50"
                >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    {tx(STRINGS.auto_form.reset, chromeLocale)}
                </button>
            </div>
        ) : null;

    if (grouped) {
        return (
            <FormSectionContext.Provider value={formSection}>
                {resetHeader}
                <GroupedFormRenderer
                    shape={grouped.shape}
                    buckets={grouped.buckets}
                    value={value as unknown as Record<string, unknown>}
                    onChange={(next) => onChange(next as T)}
                    tenantId={tenantId}
                    activeLocale={activeLocale ?? "en"}
                    renderAdornment={renderAdornment}
                    unsetValues={unsetValues}
                />
            </FormSectionContext.Provider>
        );
    }

    return (
        <FormSectionContext.Provider value={formSection}>
            {resetHeader}
            <FieldRenderer
            schema={schema as unknown as z.ZodType<unknown>}
            value={value as unknown}
            onChange={(next) => onChange(next as T)}
            labelPath={labelPath ?? []}
            fieldKey="root"
            tenantId={tenantId}
            activeLocale={activeLocale ?? "en"}
            renderAdornment={renderAdornment}
            unsetDefault={unsetValues}
            isTopLevel
            propPath={[]}
            />
        </FormSectionContext.Provider>
    );
}


interface GroupedRender {
    shape: Record<string, z.ZodType<unknown>>;
    buckets: Record<FieldGroup, string[]>;
}

interface GroupedFormRendererProps {
    shape: Record<string, z.ZodType<unknown>>;
    buckets: Record<FieldGroup, string[]>;
    value: Record<string, unknown>;
    onChange: (next: Record<string, unknown>) => void;
    tenantId?: string;
    activeLocale: LocaleCode;
    renderAdornment?: RenderFieldAdornment;
    /** What an unset on/off setting means (section defaults + unsetReads). */
    unsetValues?: Record<string, unknown>;
}

function GroupedFormRenderer(p: GroupedFormRendererProps): ReactElement {
    const locale = useResolvedEditorLocale(p.activeLocale);

    const handleField = useCallback(
        (key: string, next: unknown): void => {
            const merged = { ...p.value, [key]: next };
            if (next === undefined) {
                delete merged[key];
            }
            p.onChange(merged);
        },
        [p],
    );

    const labelFor: Record<FieldGroup, string> = {
        essential: tx(STRINGS.section_edit.group_essentials, locale),
        style: tx(STRINGS.section_edit.group_style, locale),
        logic: tx(STRINGS.section_edit.group_logic, locale),
    };

    return (
        <div className="flex flex-col gap-2" data-testid="auto-form-grouped">
            {FIELD_GROUPS_ORDER.map((group) => {
                const fields = p.buckets[group];
                if (fields.length === 0) return null;
                return (
                    <GroupAccordion
                        key={group}
                        group={group}
                        label={labelFor[group]}
                        defaultOpen={group === "essential"}
                    >
                        <div className="flex flex-col gap-3 px-3 py-3">
                            {fields
                                // UX-18: dependents of a "<base>_kind" enum hide
                                // while the kind is "none" — evaluated per render
                                // so flipping the kind reveals them instantly.
                                .filter(
                                    (key) =>
                                        isFieldEnabledBySiblings(key, p.value) &&
                                        // Inert next to a sibling switch
                                        // (lib/section-field-visibility).
                                        isFieldRelevant(key, p.value ?? {}, Object.keys(p.shape)),
                                )
                                .map((key) => (
                                <FieldRenderer
                                    key={key}
                                    schema={p.shape[key]}
                                    value={p.value?.[key]}
                                    onChange={(v) => handleField(key, v)}
                                    // Namespace under the group so testIds
                                    // stay collision-free and inspectable.
                                    labelPath={[group]}
                                    fieldKey={key}
                                    tenantId={p.tenantId}
                                    activeLocale={p.activeLocale}
                                    renderAdornment={p.renderAdornment}
                                    unsetDefault={p.unsetValues?.[key]}
                                    isTopLevel
                                    propPath={[key]}
                                    siblings={p.value}
                                />
                            ))}
                        </div>
                    </GroupAccordion>
                );
            })}
        </div>
    );
}

interface GroupAccordionProps {
    group: FieldGroup;
    label: string;
    defaultOpen: boolean;
    children: React.ReactNode;
}

function GroupAccordion(p: GroupAccordionProps): ReactElement {
    const [open, setOpen] = useState<boolean>(p.defaultOpen);
    return (
        <section
            data-testid={`auto-form-group-${p.group}`}
            data-open={open ? "true" : "false"}
            className="overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg)"
        >
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                data-testid={`auto-form-group-${p.group}-toggle`}
                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-black/3"
            >
                <span className="text-xs font-semibold uppercase tracking-wide text-foreground/80">
                    {p.label}
                </span>
                {open ? (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                ) : (
                    <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                )}
            </button>
            {open && (
                <div
                    data-testid={`auto-form-group-${p.group}-body`}
                    className="border-t border-(--card-border)"
                >
                    {p.children}
                </div>
            )}
        </section>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Re-exports                                                           */
/* ─────────────────────────────────────────────────────────────────── */

export { X as AutoFormCloseIcon };
