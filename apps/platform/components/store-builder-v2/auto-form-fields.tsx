"use client";

// =====================================================================
// AutoForm field renderer + controls (extracted from auto-form, 4.3)
// =====================================================================
// `FieldRenderer` dispatches a `FieldShape` to its control. Controls
// are colocated below (string/color/image/number/boolean/enum/array/
// object + the shared FieldHeader). The walker stays in auto-form.tsx.
// =====================================================================

import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useState,
    type ReactElement,
} from "react";
import {
    ArrowDown,
    ArrowUp,
    ChevronDown,
    ChevronRight,
    Copy as CopyIcon,
    GripVertical,
    Image as ImageIcon,
    Loader2,
    Plus,
    Trash2,
    Upload,
    X,
} from "lucide-react";
import { z } from "zod";
import type { I18nString, LocaleCode } from "@scheniders/shared";
import { parseVideoUrl } from "@scheniders/shared";
import { promiseFieldKey, type PromiseField } from "@scheniders/sections/helpers/promise-fields";
import { publicEnv as env } from "@/lib/env-public";
import { storefrontAssetUrl } from "@/lib/storefront-url";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/upload-file";
import { toast } from "@/hooks/use-toast";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useResolvedEditorLocale } from "@/lib/editor-locale-context";
import {
    knownEnumValueLabel,
    resolveEnumDefaultLabel,
    resolveEnumValueLabel,
    resolveFieldHelp,
    resolveFieldLabel,
    resolvePromiseNote,
} from "@/lib/section-field-meta";
import { I18nStringInput } from "./i18n-string-input";
import { isFieldRelevant } from "@/lib/section-field-visibility";
import { offeredEnumOptions } from "@/lib/section-retired-options";
import { resolveFieldWidget } from "@/lib/section-field-widgets";
import {
    AttributePickerField,
    CategoryPickerField,
    LinkPickerField,
    ProductPickerField,
} from "./resource-picker";
import {
    inferField,
    isSystemField,
    orderTextStack,
    type FieldShape,
} from "./auto-form-schema";

/**
 * The section a form edits, which AutoForm provides when it has one: its
 * type, for the labels and help the section gives its own fields
 * (SECTION_FIELD_META), and its promise fields (SectionDefinition.
 * promiseFields), for the notes under the fields the store reads by the
 * shop's settings. Unset, fields get the generic labels and no note.
 */
export interface FormSection {
    readonly type: string;
    readonly promiseFields?: Readonly<Record<string, PromiseField>>;
}

export const FormSectionContext = createContext<FormSection | undefined>(undefined);

/** Adornment hook the walker passes down — renders the per-field
 * breakpoint pencil for top-level fields (advanced mode only). */
export type RenderFieldAdornment = (
    fieldKey: string,
    fieldKind: FieldShape["kind"],
) => ReactElement | null;

/* ─────────────────────────────────────────────────────────────────── */
/* Renderer                                                             */
/* ─────────────────────────────────────────────────────────────────── */

export interface FieldRendererProps {
    schema: z.ZodType<unknown>;
    value: unknown;
    onChange: (next: unknown) => void;
    labelPath: string[];
    fieldKey: string;
    tenantId?: string;
    /** Active editor locale — propagated down to I18nStringInput. */
    activeLocale?: LocaleCode;
    /**
     * Render an object flat, with no titled card of its own. Used for
     * repeater items: the row is already the card and carries the title.
     */
    inline?: boolean;
    /**
     * When set + `isTopLevel`, the renderer emits the adornment ABOVE the
     * field control. Only top-level scalars and `_i18n` fields qualify
     * (arrays / nested objects are skipped per the audit's Phase-3b
     * scope to keep the surface simple).
     */
    renderAdornment?: RenderFieldAdornment;
    isTopLevel?: boolean;
    /**
     * What the store does when this field is unset (the section's own
     * default). An unset on/off setting shows as a switch in that state,
     * never as an "add" button; without a default, unset means off.
     */
    unsetDefault?: unknown;
    /**
     * The field's path in the section's props, a list item as `[]`
     * (promiseFieldKey), for its promise note. Unset: no note, nor for
     * anything inside it.
     */
    propPath?: readonly string[];
    /** The other fields of the object this field belongs to (the question
     *  above an answer), for its promise note. */
    siblings?: Readonly<Record<string, unknown>>;
}

/**
 * Copy fields a merchant writes a sentence or more into. They get a
 * textarea so the whole line stays visible; titles and button labels stay
 * one-line inputs.
 */
const LONG_COPY_KEYS = new Set<string>([
    "sub",
    "lead",
    "text",
    "caption",
    "a",
    "story",
    "body_md",
    "reassurance_text",
    "referral_body",
    "call_promise_note",
    "cod_note",
    "empty_state_message",
]);

export function FieldRenderer(props: FieldRendererProps): ReactElement {
    const {
        schema,
        value,
        onChange,
        labelPath,
        fieldKey,
        tenantId,
        activeLocale,
        renderAdornment,
        isTopLevel,
        inline = false,
        unsetDefault,
        propPath,
        siblings,
    } = props;
    const { field, optional } = useMemo(() => inferField(schema), [schema]);
    // Localized label + optional help via the field-meta channel, in the
    // section's own words where it has them.
    const section = useContext(FormSectionContext);
    const fieldLocale = useResolvedEditorLocale(activeLocale);
    const label = resolveFieldLabel(section?.type, fieldKey, fieldLocale);
    const help = resolveFieldHelp(section?.type, fieldKey, fieldLocale);
    // What the store does with this field's value when the section reads
    // it by the shop's settings (a door-check line, the delivery time).
    const promiseNote = propPath
        ? resolvePromiseNote(section?.promiseFields?.[promiseFieldKey(propPath)], value, siblings, fieldLocale)
        : null;
    const path = labelPath.concat(fieldKey);
    const testIdBase = `auto-form-${path.join(".")}`;

    const adornment = useMemo(() => {
        if (!renderAdornment || !isTopLevel) return null;
        // Only show the adornment for fields we know how to override
        // cleanly: scalars + i18n. Arrays / nested objects intentionally
        // skipped (per audit Phase-3b scope).
        const eligible =
            field.kind === "string" ||
            field.kind === "number" ||
            field.kind === "boolean" ||
            field.kind === "enum" ||
            field.kind === "i18n_string";
        if (!eligible) return null;
        return renderAdornment(fieldKey, field.kind);
    }, [renderAdornment, isTopLevel, field.kind, fieldKey]);

    const wrap = (control: ReactElement): ReactElement => {
        const withHelp = help || promiseNote ? (
            <div className="space-y-1">
                {control}
                {help && (
                    <p
                        data-testid={`${testIdBase}-help`}
                        className="text-left! text-[11px] leading-relaxed text-muted-foreground"
                    >
                        {help}
                    </p>
                )}
                {promiseNote && (
                    <p
                        data-testid={`${testIdBase}-promise-note`}
                        className="text-left! text-[11px] leading-relaxed text-muted-foreground"
                    >
                        {promiseNote}
                    </p>
                )}
            </div>
        ) : (
            control
        );
        if (!adornment) return withHelp;
        return (
            <div
                // group/field lets the adornment reveal on hover anywhere
                // in the field cluster (3.4).
                // relative: the hover-only device strip floats above the
                // field instead of reserving an empty row inside it.
                className="group/field relative flex flex-col gap-1"
                data-testid={`${testIdBase}-with-adornment`}
            >
                {adornment}
                {withHelp}
            </div>
        );
    };

    // Optional + currently unset → show "Set" affordance. On/off settings
    // and choice lists are excluded: a switch / a list with a "Default"
    // choice says what the page does today (see their cases).
    if (
        optional &&
        value === undefined &&
        field.kind !== "i18n_string" &&
        field.kind !== "boolean" &&
        field.kind !== "enum"
    ) {
        return wrap(
            <div
                className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-(--card-border) px-3 py-2"
                data-testid={`${testIdBase}-unset`}
            >
                <span className="text-sm text-muted-foreground">{label}</span>
                <button
                    type="button"
                    data-testid={`${testIdBase}-set`}
                    onClick={() => onChange(defaultValueForField(field))}
                    className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                >
                    <Plus className="h-3 w-3" aria-hidden="true" />{" "}
                    {tx(STRINGS.auto_form.set, fieldLocale)}
                </button>
            </div>,
        );
    }

    // Reference fields get a picker instead of a text box, chosen by field
    // name (see lib/section-field-widgets.ts). This reads and writes exactly
    // the value the schema already declares, so no section schema changes and
    // no stored config is rewritten.
    const widget = resolveFieldWidget(fieldKey);
    if (widget) {
        const pickerTestId = `${testIdBase}-picker`;
        const max = field.kind === "array" ? field.max : undefined;
        // A reference the section requires can be emptied, not left out.
        const pick = (next: unknown): void => onChange(next === undefined && !optional ? defaultValueForField(field) : next);
        const picker =
            widget.kind === "product" ? (
                <ProductPickerField
                    label={label}
                    value={value}
                    onChange={pick}
                    multiple={widget.multiple}
                    max={max}
                    locale={fieldLocale}
                    testId={pickerTestId}
                />
            ) : widget.kind === "attribute" ? (
                <AttributePickerField
                    label={label}
                    value={value}
                    onChange={pick}
                    multiple={widget.multiple}
                    max={max}
                    locale={fieldLocale}
                    testId={pickerTestId}
                />
            ) : widget.kind === "category" ? (
                <CategoryPickerField
                    label={label}
                    value={value}
                    onChange={pick}
                    multiple={widget.multiple}
                    max={max}
                    stores={widget.stores}
                    locale={fieldLocale}
                    testId={pickerTestId}
                />
            ) : (
                <LinkPickerField
                    label={label}
                    value={value}
                    onChange={pick}
                    // A link the section follows only to a category offers nothing else.
                    only={field.kind === "string" && field.hint === "category" ? "category" : undefined}
                    locale={fieldLocale}
                    testId={pickerTestId}
                />
            );
        return (
            <div className="space-y-1" data-testid={testIdBase}>
                {picker}
                {help && (
                    <p className="text-left! text-[11px] text-muted-foreground">
                        {help}
                    </p>
                )}
            </div>
        );
    }

    let control: ReactElement;
    switch (field.kind) {
        case "string":
            control = (
                <StringControl
                    label={label}
                    value={(value as string | undefined) ?? ""}
                    onChange={(v) => onChange(v === "" && optional ? undefined : v)}
                    hint={field.hint}
                    isUrl={field.isUrl}
                    optional={optional}
                    onClear={optional ? () => onChange(undefined) : undefined}
                    tenantId={tenantId}
                    testIdBase={testIdBase}
                />
            );
            break;
        case "number":
            control = (
                <NumberControl
                    label={label}
                    value={value as number | undefined}
                    onChange={(v) => onChange(v)}
                    min={field.min}
                    max={field.max}
                    integer={field.integer}
                    optional={optional}
                    onClear={optional ? () => onChange(undefined) : undefined}
                    testIdBase={testIdBase}
                />
            );
            break;
        case "boolean":
            control = (
                <BooleanControl
                    label={label}
                    value={
                        value === undefined
                            ? unsetDefault === true
                            : (value as boolean)
                    }
                    onChange={onChange}
                    testIdBase={testIdBase}
                />
            );
            break;
        case "enum":
            control = (
                <EnumControl
                    label={label}
                    value={(value as string | undefined) ?? ""}
                    options={offeredEnumOptions(field.options, value)}
                    onChange={onChange}
                    optional={optional}
                    onClear={optional ? () => onChange(undefined) : undefined}
                    defaultLabel={resolveEnumDefaultLabel(fieldKey, fieldLocale) ?? undefined}
                    testIdBase={testIdBase}
                />
            );
            break;
        case "literal":
            control = (
                <input
                    type="hidden"
                    data-testid={`${testIdBase}-literal`}
                    value={String(field.value ?? "")}
                    readOnly
                />
            );
            break;
        case "i18n_string":
            control = (
                <I18nStringInput
                    label={label}
                    value={(value as I18nString | undefined) ?? {}}
                    onChange={(next) => onChange(next)}
                    testIdPrefix={testIdBase}
                    activeLocale={activeLocale}
                    multiline={LONG_COPY_KEYS.has(fieldKey.replace(/_i18n$/, ""))}
                />
            );
            break;
        case "array":
            control = (
                <ArrayControl
                    label={label}
                    value={(value as unknown[] | undefined) ?? []}
                    element={field.element}
                    min={field.min}
                    max={field.max}
                    onChange={onChange}
                    labelPath={path}
                    tenantId={tenantId}
                    activeLocale={activeLocale}
                    testIdBase={testIdBase}
                    propPath={propPath}
                />
            );
            break;
        case "object":
            control = (
                <ObjectControl
                    label={label}
                    shape={field.shape}
                    value={(value as Record<string, unknown> | undefined) ?? {}}
                    onChange={onChange}
                    labelPath={path}
                    tenantId={tenantId}
                    activeLocale={activeLocale}
                    testIdBase={testIdBase}
                    flat={inline}
                    propPath={propPath}
                    unsetDefaults={
                        unsetDefault !== null && typeof unsetDefault === "object" && !Array.isArray(unsetDefault)
                            ? (unsetDefault as Record<string, unknown>)
                            : undefined
                    }
                />
            );
            break;
        default:
            control = (
                <div className="text-xs text-muted-foreground" data-testid={`${testIdBase}-unknown`}>
                    {tFormat(STRINGS.auto_form.unsupported_field, fieldLocale, { label })}
                </div>
            );
    }
    return wrap(control);
}

/**
 * A fresh value for a field, one its section takes: an item added to a list
 * shows at once with its fields empty. A value the schema refuses would
 * hide the whole section until every required field was filled.
 */
export function defaultValueForField(field: FieldShape): unknown {
    switch (field.kind) {
        case "string":
            return "";
        case "number":
            // A share of the whole (a spot on a photo, a shade) starts halfway.
            if (field.min === 0 && (field.max === 1 || field.max === 100)) return field.max / 2;
            return field.min ?? 0;
        case "boolean":
            return false;
        case "enum":
            return offeredEnumOptions(field.options, undefined)[0] ?? "";
        case "literal":
            return field.value;
        case "array":
            return Array.from({ length: field.min ?? 0 }, () => defaultValueForField(inferField(field.element).field));
        case "object":
            return Object.fromEntries(
                Object.entries(field.shape)
                    .filter(([, schema]) => !schema.safeParse(undefined).success)
                    .map(([key, schema]) => [key, defaultValueForField(inferField(schema).field)]),
            );
        case "i18n_string":
            return {};
        default:
            return undefined;
    }
}

/* ─────────────────────────────────────────────────────────────────── */
/* Controls                                                             */
/* ─────────────────────────────────────────────────────────────────── */

interface FieldHeaderProps {
    label: string;
    onClear?: () => void;
    testIdBase: string;
}

export function FieldHeader({ label, onClear, testIdBase }: FieldHeaderProps): ReactElement {
    const locale = useResolvedEditorLocale();
    return (
        <div className="flex items-center justify-between gap-2">
            <label className="text-sm font-medium">{label}</label>
            {onClear && (
                <button
                    type="button"
                    data-testid={`${testIdBase}-clear`}
                    onClick={onClear}
                    className="text-[11px] text-muted-foreground hover:text-foreground"
                >
                    {tx(STRINGS.auto_form.use_default, locale)}
                </button>
            )}
        </div>
    );
}

interface StringControlProps {
    label: string;
    value: string;
    onChange: (next: string) => void;
    hint?: string;
    isUrl?: boolean;
    optional: boolean;
    onClear?: () => void;
    tenantId?: string;
    testIdBase: string;
}

export function StringControl(p: StringControlProps): ReactElement {
    if (p.hint === "image") {
        return (
            <ImageControl
                label={p.label}
                value={p.value}
                onChange={p.onChange}
                tenantId={p.tenantId}
                onClear={p.onClear}
                testIdBase={p.testIdBase}
            />
        );
    }
    if (p.hint === "color") {
        return (
            <ColorControl
                label={p.label}
                value={p.value}
                onChange={p.onChange}
                onClear={p.onClear}
                testIdBase={p.testIdBase}
            />
        );
    }
    if (p.hint === "video") {
        return (
            <VideoControl
                label={p.label}
                value={p.value}
                onChange={p.onChange}
                onClear={p.onClear}
                testIdBase={p.testIdBase}
            />
        );
    }
    if (p.hint === "multiline") {
        return (
            <div className="space-y-1.5">
                <FieldHeader label={p.label} onClear={p.onClear} testIdBase={p.testIdBase} />
                <textarea
                    data-testid={`${p.testIdBase}-textarea`}
                    value={p.value}
                    onChange={(e) => p.onChange(e.target.value)}
                    rows={3}
                    className={cn(
                        "w-full rounded-xl border border-(--card-border) bg-background px-3.5 py-2.5 text-sm",
                        "focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary",
                        "transition-colors resize-y min-h-[88px]",
                    )}
                />
            </div>
        );
    }
    return (
        <div className="space-y-1.5">
            <FieldHeader label={p.label} onClear={p.onClear} testIdBase={p.testIdBase} />
            <input
                type={p.isUrl ? "url" : "text"}
                data-testid={`${p.testIdBase}-input`}
                value={p.value}
                onChange={(e) => p.onChange(e.target.value)}
                className={cn(
                    "w-full rounded-xl border border-(--card-border) bg-background px-3.5 py-2.5 text-sm",
                    "focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary",
                    "transition-colors",
                )}
            />
        </div>
    );
}

interface VideoControlProps {
    label: string;
    value: string;
    onChange: (next: string) => void;
    onClear?: () => void;
    testIdBase: string;
}

/**
 * A video link, with the editor saying back what it recognised.
 *
 * A video field used to be a bare text box. That is the one field where
 * silence is unaffordable: a link the storefront cannot read renders **no
 * section at all**, so a merchant who pastes an Instagram reel or a
 * half-copied URL sees their section vanish from the page with nothing
 * anywhere telling them why. Naming the provider — or saying plainly that the
 * link will not play — turns a mystery into a correction.
 *
 * There is no upload button on purpose. Tenant assets are capped well below
 * the size of any real clip, so a video lives on YouTube, on Vimeo, or on a
 * URL the merchant already hosts.
 */
export function VideoControl(p: VideoControlProps): ReactElement {
    const locale = useResolvedEditorLocale();
    const trimmed = p.value.trim();
    const parsed = trimmed ? parseVideoUrl(trimmed) : null;

    const detected =
        parsed?.provider === "youtube"
            ? tx(STRINGS.auto_form.video_detected_youtube, locale)
            : parsed?.provider === "vimeo"
              ? tx(STRINGS.auto_form.video_detected_vimeo, locale)
              : parsed?.provider === "file"
                ? tx(STRINGS.auto_form.video_detected_file, locale)
                : null;

    return (
        <div className="space-y-1.5">
            <FieldHeader label={p.label} onClear={p.onClear} testIdBase={p.testIdBase} />
            <input
                type="url"
                dir="ltr"
                data-testid={`${p.testIdBase}-video-input`}
                value={p.value}
                onChange={(e) => p.onChange(e.target.value)}
                placeholder={tx(STRINGS.auto_form.video_url_placeholder, locale)}
                className={cn(
                    "w-full rounded-xl border border-(--card-border) bg-background px-3.5 py-2.5 text-sm",
                    "focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary",
                    "transition-colors",
                )}
            />
            {detected && (
                <p
                    data-testid={`${p.testIdBase}-video-detected`}
                    className="text-xs text-emerald-600 dark:text-emerald-400"
                >
                    {detected}
                </p>
            )}
            {trimmed && !parsed && (
                <p
                    data-testid={`${p.testIdBase}-video-unrecognized`}
                    className="text-xs text-amber-600"
                >
                    {tx(STRINGS.auto_form.video_unrecognized, locale)}
                </p>
            )}
        </div>
    );
}

interface ColorControlProps {
    label: string;
    value: string;
    onChange: (next: string) => void;
    onClear?: () => void;
    testIdBase: string;
}

export function ColorControl(p: ColorControlProps): ReactElement {
    const hex = p.value || "#000000";
    return (
        <div className="space-y-1.5">
            <FieldHeader label={p.label} onClear={p.onClear} testIdBase={p.testIdBase} />
            <div className="flex items-center gap-2">
                <input
                    type="color"
                    data-testid={`${p.testIdBase}-color`}
                    value={hex}
                    onChange={(e) => p.onChange(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded-md border border-(--card-border) bg-transparent"
                    aria-label={`${p.label} color`}
                />
                <input
                    type="text"
                    data-testid={`${p.testIdBase}-hex`}
                    value={p.value}
                    onChange={(e) => p.onChange(e.target.value)}
                    placeholder="#000000"
                    className={cn(
                        "flex-1 rounded-xl border border-(--card-border) bg-background px-3.5 py-2 font-mono text-sm",
                        "focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary",
                    )}
                />
            </div>
        </div>
    );
}

/** A photo in the storefront's own folder ("/example-products/looks/…"). */
const LOOK_PHOTO = /^\/[^/].*\.(avif|jpe?g|png|svg|webp)$/i;

interface ImageControlProps {
    label: string;
    value: string;
    onChange: (next: string) => void;
    tenantId?: string;
    onClear?: () => void;
    testIdBase: string;
}

export function ImageControl(p: ImageControlProps): ReactElement {
    const imageLocale = useResolvedEditorLocale();
    const [uploading, setUploading] = useState<boolean>(false);

    const handleUpload = useCallback(
        async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (!p.tenantId) {
                toast.error(
                    tx(STRINGS.brand_kit_body.upload_failed_title, imageLocale),
                    tx(STRINGS.brand_kit_body.upload_failed_body, imageLocale),
                );
                return;
            }
            const max = 4 * 1024 * 1024;
            if (file.size > max) {
                toast.error(
                    tFormat(STRINGS.brand_kit_body.upload_too_large, imageLocale, {
                        label: p.label,
                        mb: 4,
                    }),
                );
                return;
            }
            const ext = file.name.split(".").pop()?.toLowerCase() || "png";
            const path = `${p.tenantId}/section-${crypto.randomUUID()}.${ext}`;
            setUploading(true);
            try {
                await uploadFile("tenant-assets", path, file);
                const {
                    data: { publicUrl },
                } = supabase.storage.from("tenant-assets").getPublicUrl(path);
                p.onChange(publicUrl);
                toast.success(
                    tFormat(STRINGS.brand_kit_body.upload_success, imageLocale, {
                        label: p.label,
                    }),
                );
            } catch (err: unknown) {
                console.error("[auto-form] image upload failed:", err);
                toast.error(
                    tx(STRINGS.brand_kit_body.upload_failed_title, imageLocale),
                    tx(STRINGS.brand_kit_body.upload_failed_body, imageLocale),
                );
            } finally {
                setUploading(false);
            }
        },
        [p, imageLocale],
    );
    // An image in our own storage (any bucket: section uploads, product
    // photos…) or one that came with the store's look has an address that
    // means nothing to the owner, so the link box is only for pasting an
    // outside image (or when there is none yet).
    const isOwnImage = p.value.includes("/storage/v1/object/public/") || LOOK_PHOTO.test(p.value);

    return (
        <div className="space-y-1.5">
            <FieldHeader label={p.label} onClear={p.onClear} testIdBase={p.testIdBase} />
            <div className="flex items-stretch gap-3">
                <div
                    className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-(--card-border) bg-muted/30"
                    data-testid={`${p.testIdBase}-preview`}
                >
                    {p.value ? (
                        <>
                            {/* eslint-disable-next-line @next/next/no-img-element -- image URL may be on any host a merchant pasted; next/image only serves allowlisted hosts */}
                            <img
                                src={storefrontAssetUrl(p.value, env.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN)}
                                alt={p.label}
                                className="h-full w-full object-cover"
                            />
                            <button
                                type="button"
                                data-testid={`${p.testIdBase}-remove`}
                                aria-label={tx(STRINGS.auto_form.remove_image, imageLocale)}
                                title={tx(STRINGS.auto_form.remove_image, imageLocale)}
                                onClick={() => (p.onClear ? p.onClear() : p.onChange(""))}
                                className="absolute end-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-background/90 text-foreground shadow-sm transition-colors hover:bg-background"
                            >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                        </>
                    ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                            <ImageIcon className="h-4 w-4" aria-hidden="true" />
                        </div>
                    )}
                </div>
                {/* `relative` holds the hidden file input here: placed from the page's
                    corner, opening it scrolls the whole editor. */}
                <label
                    className={cn(
                        "relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-(--card-border) px-3 py-2 text-center transition-colors",
                        "hover:border-primary/50 hover:bg-primary/5",
                        uploading && "pointer-events-none opacity-60",
                    )}
                >
                    {uploading ? (
                        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    ) : (
                        <Upload className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="text-[11px] text-muted-foreground">
                        {uploading
                            ? tx(STRINGS.auto_form.uploading, imageLocale)
                            : tx(STRINGS.auto_form.upload_image, imageLocale)}
                    </span>
                    <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        data-testid={`${p.testIdBase}-upload`}
                        onChange={handleUpload}
                    />
                </label>
            </div>
            {!isOwnImage && (
            <input
                type="url"
                dir="ltr"
                data-testid={`${p.testIdBase}-url`}
                value={p.value}
                onChange={(e) => p.onChange(e.target.value)}
                placeholder={tx(STRINGS.auto_form.image_url_placeholder, imageLocale)}
                className={cn(
                    "w-full rounded-xl border border-(--card-border) bg-background px-3.5 py-2 text-sm",
                    "focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary",
                )}
            />
            )}
        </div>
    );
}

interface NumberControlProps {
    label: string;
    value: number | undefined;
    onChange: (next: number | undefined) => void;
    min?: number;
    max?: number;
    integer?: boolean;
    optional: boolean;
    onClear?: () => void;
    testIdBase: string;
}

/** With more values than this, a slider can't be stopped at the one wanted. */
const SLIDER_VALUES = 1000;

export function NumberControl(p: NumberControlProps): ReactElement {
    const locale = useResolvedEditorLocale();
    // A bounded range (both min + max) gets a slider for fast, in-range
    // adjustment (C7). Step is 1 for integers, else a fine fraction so 0–1
    // ratios (e.g. opacity) feel continuous.
    const span = p.min !== undefined && p.max !== undefined ? p.max - p.min : null;
    const step = p.integer ? 1 : span !== null && span > 0 && span <= 2 ? 0.01 : 1;
    const slides = span !== null && span / step <= SLIDER_VALUES;
    // What is being typed, kept apart until it is a number the section
    // takes: one outside its range would hide the whole section.
    const [typed, setTyped] = useState<string | null>(null);
    const fit = (n: number): number =>
        Math.min(p.max ?? Infinity, Math.max(p.min ?? -Infinity, p.integer ? Math.round(n) : n));
    const type = (raw: string): void => {
        setTyped(raw);
        // C12: clearing a required number snaps to the min (not a silent 0,
        // which can mean "hide everything"); optional clears to undefined.
        if (raw === "") p.onChange(p.optional ? undefined : (p.min ?? 0));
        else if (fit(Number(raw)) === Number(raw)) p.onChange(Number(raw));
    };
    const settle = (): void => {
        if (typed) p.onChange(fit(Number(typed)));
        setTyped(null);
    };
    const limits: string[] = [];
    // "Minimum: 0" on a count says nothing, so it is left out.
    if (p.min) limits.push(tFormat(STRINGS.auto_form.min_hint, locale, { min: p.min.toLocaleString("en-US") }));
    if (p.max !== undefined) limits.push(tFormat(STRINGS.auto_form.max_hint, locale, { max: p.max.toLocaleString("en-US") }));

    return (
        <div className="space-y-1.5">
            <FieldHeader label={p.label} onClear={p.onClear} testIdBase={p.testIdBase} />
            <div className={cn("flex items-center gap-3")}>
                {slides && (
                    <input
                        type="range"
                        data-testid={`${p.testIdBase}-slider`}
                        aria-label={p.label}
                        min={p.min}
                        max={p.max}
                        step={step}
                        value={p.value ?? p.min}
                        onChange={(e) => p.onChange(Number(e.target.value))}
                        className="flex-1 accent-(--bk-primary,#ec4899)"
                    />
                )}
                <input
                    type="number"
                    data-testid={`${p.testIdBase}-input`}
                    value={typed ?? p.value ?? ""}
                    min={p.min}
                    max={p.max}
                    step={step}
                    onChange={(e) => type(e.target.value)}
                    onBlur={settle}
                    className={cn(
                        "rounded-xl border border-(--card-border) bg-background px-3.5 py-2.5 text-sm",
                        "focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary",
                        slides ? "w-20 shrink-0 text-center" : "w-full",
                    )}
                />
            </div>
            {/* A slider shows its range; without one the limits are spelled out. */}
            {!slides && limits.length > 0 && (
                <p className="text-[11px] text-muted-foreground">{limits.join(" · ")}</p>
            )}
        </div>
    );
}

interface BooleanControlProps {
    label: string;
    value: boolean | undefined;
    onChange: (next: boolean) => void;
    testIdBase: string;
}

export function BooleanControl(p: BooleanControlProps): ReactElement {
    const on = !!p.value;
    return (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-(--card-border) bg-(--card-bg) px-3 py-2">
            <label className="text-sm font-medium">{p.label}</label>
            <button
                type="button"
                role="switch"
                aria-checked={on}
                data-testid={`${p.testIdBase}-switch`}
                onClick={() => p.onChange(!on)}
                className={cn(
                    "relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors",
                    on ? "bg-primary" : "bg-muted",
                )}
            >
                <span
                    className={cn(
                        "inline-block h-5 w-5 rounded-full bg-white shadow transition-transform",
                        on ? "translate-x-[18px] dark:bg-zinc-900" : "translate-x-0.5",
                    )}
                />
            </button>
        </div>
    );
}

interface EnumControlProps {
    label: string;
    value: string;
    options: string[];
    onChange: (next: string) => void;
    optional: boolean;
    onClear?: () => void;
    /** Field-specific wording for the unset choice. */
    defaultLabel?: string;
    testIdBase: string;
}

const SEGMENTED_MAX_CHARS = 32;

export function EnumControl(p: EnumControlProps): ReactElement {
    const locale = useResolvedEditorLocale();
    // An optional choice that is unset uses the section's built-in look,
    // which is often none of the listed options — so "Default" is a real
    // choice of its own (picking it clears the value).
    const DEFAULT = "";
    const choices = p.optional ? [DEFAULT, ...p.options] : p.options;
    const labelFor = (opt: string): string =>
        opt === DEFAULT ? (p.defaultLabel ?? tx(STRINGS.auto_form.enum_default, locale)) : resolveEnumValueLabel(opt, locale);
    const pick = (opt: string): void => {
        if (opt === DEFAULT) p.onClear?.();
        else p.onChange(opt);
    };
    // A pill row only while every label fits on one line in the inspector
    // (~32 characters across it); longer labels wrap and the pills go
    // uneven, so they get the dropdown instead.
    const labelChars = choices.reduce((sum, opt) => sum + labelFor(opt).length, 0);
    const useSegmented = p.options.length > 0 && choices.length <= 4 && labelChars <= SEGMENTED_MAX_CHARS;
    // Left/right choices are positions on the page, so they keep the page's
    // left on the left even when the editor reads right-to-left.
    const isSpatial = p.options.includes("left") && p.options.includes("right");
    return (
        <div className="space-y-1.5">
            {/* No header «مسح» link: the «الافتراضي» choice already clears. */}
            <FieldHeader label={p.label} testIdBase={p.testIdBase} />
            {useSegmented ? (
                <div
                    role="radiogroup"
                    aria-label={p.label}
                    data-testid={`${p.testIdBase}-segmented`}
                    dir={isSpatial ? "ltr" : undefined}
                    className="inline-flex w-full rounded-xl border border-(--card-border) bg-(--card-bg) p-1"
                >
                    {choices.map((opt) => {
                        const active = opt === p.value;
                        return (
                            <button
                                key={opt || "default"}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                data-testid={`${p.testIdBase}-option-${opt || "default"}`}
                                onClick={() => pick(opt)}
                                className={cn(
                                    "flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                                    active
                                        ? "bg-foreground text-background"
                                        : "text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                                )}
                            >
                                {labelFor(opt)}
                            </button>
                        );
                    })}
                </div>
            ) : (
                <select
                    data-testid={`${p.testIdBase}-select`}
                    value={p.value}
                    onChange={(e) => pick(e.target.value)}
                    className={cn(
                        "w-full rounded-xl border border-(--card-border) bg-background px-3 py-2.5 text-sm",
                        "focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary",
                    )}
                >
                    {choices.map((opt) => (
                        <option key={opt || "default"} value={opt}>
                            {labelFor(opt)}
                        </option>
                    ))}
                </select>
            )}
        </div>
    );
}

interface ArrayControlProps {
    label: string;
    value: unknown[];
    element: z.ZodType<unknown>;
    /** The fewest and most items the section takes. */
    min?: number;
    max?: number;
    onChange: (next: unknown[]) => void;
    labelPath: string[];
    tenantId?: string;
    activeLocale?: LocaleCode;
    testIdBase: string;
    /** The list's path in the section's props (FieldRendererProps.propPath). */
    propPath?: readonly string[];
}

export function ArrayControl(p: ArrayControlProps): ReactElement {
    const arrayLocale = useResolvedEditorLocale(p.activeLocale);
    const full = p.max !== undefined && p.value.length >= p.max;
    const fewest = p.min !== undefined && p.value.length <= p.min;
    const handleAdd = useCallback((): void => {
        const { field } = inferField(p.element);
        const fresh = defaultValueForField(field);
        p.onChange([...p.value, fresh]);
    }, [p]);

    const handleRemove = useCallback(
        (index: number): void => {
            const next = p.value.slice();
            next.splice(index, 1);
            p.onChange(next);
        },
        [p],
    );

    const handleMove = useCallback(
        (from: number, to: number): void => {
            if (to < 0 || to >= p.value.length) return;
            const next = p.value.slice();
            const [item] = next.splice(from, 1);
            next.splice(to, 0, item);
            p.onChange(next);
        },
        [p],
    );

    const updateItem = useCallback(
        (index: number, val: unknown): void => {
            const next = p.value.slice();
            next[index] = val;
            p.onChange(next);
        },
        [p],
    );

    const handleDuplicate = useCallback(
        (index: number): void => {
            const next = p.value.slice();
            const clone = JSON.parse(JSON.stringify(next[index])) as unknown;
            next.splice(index + 1, 0, clone);
            p.onChange(next);
        },
        [p],
    );

    // C8: items collapse by default — a 6-item testimonials list reads as
    // six labeled cards, not an endless form. A freshly-added item opens
    // so the merchant can fill it immediately.
    const [openItems, setOpenItems] = useState<Set<number>>(() => new Set());
    const toggleItem = (i: number): void => {
        setOpenItems((prev) => {
            const next = new Set(prev);
            if (next.has(i)) next.delete(i);
            else next.add(i);
            return next;
        });
    };
    const handleAddOpen = useCallback((): void => {
        handleAdd();
        setOpenItems((prev) => new Set(prev).add(p.value.length));
    }, [handleAdd, p.value.length]);

    return (
        <div className="space-y-2" data-testid={`${p.testIdBase}-array`}>
            <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-medium">
                    {p.label}{" "}
                    <span className="text-[11px] font-normal text-muted-foreground">
                        ({p.max === undefined ? p.value.length : tFormat(STRINGS.auto_form.count_of, arrayLocale, { count: p.value.length, max: p.max })})
                    </span>
                </label>
                <button
                    type="button"
                    data-testid={`${p.testIdBase}-add`}
                    onClick={handleAddOpen}
                    disabled={full}
                    className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <Plus className="h-3 w-3" aria-hidden="true" />{" "}
                    {tx(STRINGS.auto_form.add, arrayLocale)}
                </button>
            </div>
            {p.value.length === 0 ? (
                <div
                    data-testid={`${p.testIdBase}-empty`}
                    className="rounded-xl border border-dashed border-(--card-border) px-3 py-4 text-center text-[11px] text-muted-foreground"
                >
                    {tx(STRINGS.auto_form.no_items, arrayLocale)}
                </div>
            ) : (
                <ul className="flex flex-col gap-2">
                    {p.value.map((item, i) => {
                        const isOpen = openItems.has(i);
                        const summary = summarizeArrayItem(item, arrayLocale);
                        return (
                        <li
                            key={i}
                            data-testid={`${p.testIdBase}-item-${i}`}
                            data-open={isOpen ? "true" : "false"}
                            className="rounded-xl border border-(--card-border) bg-(--card-bg) p-2"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    aria-expanded={isOpen}
                                    aria-label={tx(
                                        isOpen
                                            ? STRINGS.auto_form.collapse_item
                                            : STRINGS.auto_form.expand_item,
                                        arrayLocale,
                                    )}
                                    data-testid={`${p.testIdBase}-item-${i}-toggle`}
                                    onClick={() => toggleItem(i)}
                                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[12px] font-semibold text-foreground/85 transition-colors hover:text-foreground"
                                >
                                    <GripVertical
                                        className="h-3 w-3 shrink-0 text-muted-foreground"
                                        aria-hidden="true"
                                    />
                                    <span className="truncate">
                                        {summary ??
                                            tFormat(STRINGS.auto_form.item_n, arrayLocale, {
                                                n: i + 1,
                                            })}
                                    </span>
                                    <span
                                        aria-hidden="true"
                                        className="text-[10px] text-muted-foreground"
                                    >
                                        {isOpen ? (
                                            <ChevronDown className="h-3 w-3" />
                                        ) : (
                                            <ChevronRight className="h-3 w-3" />
                                        )}
                                    </span>
                                </button>
                                <div className="flex shrink-0 items-center gap-1">
                                    <button
                                        type="button"
                                        aria-label={tx(STRINGS.auto_form.move_up, arrayLocale)}
                                        data-testid={`${p.testIdBase}-item-${i}-up`}
                                        disabled={i === 0}
                                        onClick={() => handleMove(i, i - 1)}
                                        className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        <ArrowUp className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={tx(STRINGS.auto_form.move_down, arrayLocale)}
                                        data-testid={`${p.testIdBase}-item-${i}-down`}
                                        disabled={i === p.value.length - 1}
                                        onClick={() => handleMove(i, i + 1)}
                                        className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        <ArrowDown className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={tx(STRINGS.auto_form.duplicate_item, arrayLocale)}
                                        title={tx(STRINGS.auto_form.duplicate_item, arrayLocale)}
                                        data-testid={`${p.testIdBase}-item-${i}-duplicate`}
                                        disabled={full}
                                        onClick={() => handleDuplicate(i)}
                                        className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        <CopyIcon className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={tx(STRINGS.auto_form.remove_item, arrayLocale)}
                                        data-testid={`${p.testIdBase}-item-${i}-remove`}
                                        disabled={fewest}
                                        onClick={() => handleRemove(i)}
                                        className="inline-flex h-6 w-6 items-center justify-center rounded text-red-800 dark:text-red-400 transition-colors hover:bg-red-50 dark:hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                            {isOpen && (
                                <div className="mt-2">
                                    <FieldRenderer
                                        schema={p.element}
                                        value={item}
                                        onChange={(v) => updateItem(i, v)}
                                        labelPath={p.labelPath}
                                        fieldKey={`item_${i}`}
                                        tenantId={p.tenantId}
                                        activeLocale={p.activeLocale}
                                        inline
                                        propPath={p.propPath ? [...p.propPath, "[]"] : undefined}
                                    />
                                </div>
                            )}
                        </li>
                        );
                    })}
                </ul>
            )}
            {full && (
                <p data-testid={`${p.testIdBase}-full`} className="text-left! text-[11px] leading-relaxed text-muted-foreground">
                    {tx(STRINGS.auto_form.list_full, arrayLocale)}
                </p>
            )}
        </div>
    );
}

/**
 * C8: derive a human summary for a repeater item from its first
 * text-carrying field (i18n title/question/quote/name…), so the
 * collapsed row reads "وصلني بنفس اليوم…" instead of "Item 2".
 */
const SUMMARY_KEYS = [
    "title_i18n",
    "heading_i18n",
    "label_i18n",
    "q_i18n",
    "quote_i18n",
    "name_i18n",
    "word_i18n",
    "text_i18n",
    "body_i18n",
    "author_name",
    "name",
    "label",
    "title",
] as const;

export function summarizeArrayItem(item: unknown, locale: LocaleCode): string | null {
    if (!item || typeof item !== "object") {
        return typeof item === "string" && isReadable(item) ? truncate(item) : null;
    }
    const rec = item as Record<string, unknown>;
    // The item itself is a translated string ({ ar, en }): a list of facts,
    // bullet points, etc.
    if (Object.keys(rec).length > 0 && Object.keys(rec).every((k) => LOCALE_KEY.test(k))) {
        return pickI18n(rec, locale);
    }
    // A stat ({ value: "+3,000", label_i18n: "طلب وصل" }) reads as both
    // together: the caption alone does not say which row it is.
    if (typeof rec.value === "string" && rec.value.trim() && rec.label_i18n && typeof rec.label_i18n === "object") {
        const caption = pickI18n(rec.label_i18n as Record<string, unknown>, locale);
        if (caption) return truncate(`${rec.value.trim()} ${caption}`);
    }
    // A live proof slot ({ metric: "completed_orders", label_i18n: "طلب وصل" })
    // shows a number the store counts itself: name that number beside the
    // caption so the row says which figure it is.
    if (typeof rec.metric === "string" && rec.label_i18n && typeof rec.label_i18n === "object") {
        const caption = pickI18n(rec.label_i18n as Record<string, unknown>, locale);
        const live = knownEnumValueLabel(rec.metric, locale);
        if (caption && live) return truncate(`${caption} · ${live}`);
    }
    // Known title-ish keys first, then any other text the merchant wrote.
    const keys = [...SUMMARY_KEYS, ...Object.keys(rec).filter((k) => !(SUMMARY_KEYS as readonly string[]).includes(k))];
    for (const key of keys) {
        const v = rec[key];
        if (typeof v === "string" && isReadable(v)) return truncate(v);
        if (v && typeof v === "object" && !Array.isArray(v)) {
            const picked = pickI18n(v as Record<string, unknown>, locale);
            if (picked) return picked;
        }
    }
    return null;
}

const LOCALE_KEY = /^(en|ar|ku)$/;

function pickI18n(map: Record<string, unknown>, locale: LocaleCode): string | null {
    const s = map[locale] ?? map.ar ?? map.en ?? map.ku;
    return typeof s === "string" && isReadable(s) ? truncate(s) : null;
}

/**
 * A row title must be something the merchant wrote. Links, paths, colour
 * codes and slugs ("summer-sale", "/collections/x", "#f23a12") are machine
 * values; the row falls back to "Item N" instead of showing them.
 */
function isReadable(s: string): boolean {
    const v = s.trim();
    if (!v) return false;
    if (/^(https?:\/\/|\/|www\.|data:)/i.test(v)) return false;
    if (/^#[0-9a-f]{3,8}$/i.test(v)) return false;
    // Slugs and keys: lowercase latin with no spaces ("work", "summer-sale").
    // A merchant's own words have spaces, capitals or Arabic script.
    if (/^[a-z0-9]+([-_/.][a-z0-9]+)*$/.test(v)) return false;
    return true;
}

function truncate(s: string): string {
    const trimmed = s.trim();
    return trimmed.length > 42 ? `${trimmed.slice(0, 42)}…` : trimmed;
}

interface ObjectControlProps {
    label: string;
    shape: Record<string, z.ZodType<unknown>>;
    value: Record<string, unknown>;
    onChange: (next: Record<string, unknown>) => void;
    labelPath: string[];
    tenantId?: string;
    activeLocale?: LocaleCode;
    testIdBase: string;
    /** No titled card — the parent (a repeater row) already frames it. */
    flat?: boolean;
    /** What each unset field means, keyed like `shape`. */
    unsetDefaults?: Record<string, unknown>;
    /** The object's path in the section's props (FieldRendererProps.propPath). */
    propPath?: readonly string[];
}

export function ObjectControl(p: ObjectControlProps): ReactElement {
    const shapeKeys = Object.keys(p.shape);
    // Drop fields a sibling switch makes inert (e.g. hand-written cards
    // while the section reads real categories) — editing them does nothing —
    // and fields only the platform writes.
    const fields = orderTextStack(
        shapeKeys.filter((k) => !isSystemField(p.shape[k]) && isFieldRelevant(k, p.value, shapeKeys)),
    );
    const isRoot = p.testIdBase === "auto-form-root";
    const isInline = fields.length < 2;
    const [open, setOpen] = useState<boolean>(true);

    const handleField = useCallback(
        (key: string, next: unknown): void => {
            const merged = { ...p.value, [key]: next };
            // Strip undefined keys for cleanliness when the field is optional
            // and the user cleared it.
            if (next === undefined) {
                delete merged[key];
            }
            p.onChange(merged);
        },
        [p],
    );

    const body = (
        <div className="flex flex-col gap-3">
            {fields.map((key) => (
                <FieldRenderer
                    key={key}
                    schema={p.shape[key]}
                    value={p.value[key]}
                    onChange={(v) => handleField(key, v)}
                    labelPath={p.labelPath}
                    fieldKey={key}
                    tenantId={p.tenantId}
                    activeLocale={p.activeLocale}
                    unsetDefault={p.unsetDefaults?.[key]}
                    propPath={p.propPath ? [...p.propPath, key] : undefined}
                    siblings={p.value}
                />
            ))}
        </div>
    );

    if (isRoot || isInline || p.flat) return body;

    return (
        <section
            data-testid={`${p.testIdBase}-object`}
            className="rounded-xl border border-(--card-border) bg-(--card-bg)"
        >
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                data-testid={`${p.testIdBase}-toggle`}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
            >
                <span className="text-sm font-semibold">{p.label}</span>
                {open ? (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                ) : (
                    <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                )}
            </button>
            {open && (
                <div className="border-t border-(--card-border) px-3 py-3">{body}</div>
            )}
        </section>
    );
}

