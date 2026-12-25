// =====================================================================
// AutoForm schema introspection (extracted from auto-form, 4.3)
// =====================================================================
// Zod-walking helpers: unwrap optional/default wrappers, detect
// I18nString shapes, and infer the control descriptor (`FieldShape`)
// each field renders with. Pure — no React.
// =====================================================================

import { z } from "zod";

/* ─────────────────────────────────────────────────────────────────── */
/* Field shape introspection                                            */
/* ─────────────────────────────────────────────────────────────────── */

export type FieldShape =
    | { kind: "string"; hint?: string; isUrl?: boolean }
    | { kind: "number"; min?: number; max?: number; integer?: boolean }
    | { kind: "boolean" }
    | { kind: "enum"; options: string[] }
    | { kind: "literal"; value: unknown }
    | { kind: "array"; element: z.ZodType<unknown>; min?: number; max?: number }
    | { kind: "object"; shape: Record<string, z.ZodType<unknown>> }
    | { kind: "i18n_string" }
    | { kind: "unknown" };

export interface UnwrappedSchema {
    schema: z.ZodType<unknown>;
    optional: boolean;
    description?: string;
}

/** Unwrap `.optional()` / `.nullable()` and surface `.describe()` text. */
export function unwrap(schema: z.ZodType<unknown>): UnwrappedSchema {
    let current: z.ZodType<unknown> = schema;
    let optional = false;
    let description: string | undefined = current.description;

    // z.optional / z.nullable / z.default / z.catch produce wrappers with an
    // inner type. Walk through them until we hit something concrete. A
    // `.catch()` only changes how a bad stored value parses, so the field
    // keeps the control of the type it wraps.
    let safety = 0;
    while (safety++ < 8) {
        const defAny = current._def as { type?: string; innerType?: z.ZodType<unknown> };
        if (
            (defAny.type === "optional" ||
                defAny.type === "nullable" ||
                defAny.type === "default" ||
                defAny.type === "catch") &&
            defAny.innerType
        ) {
            optional = optional || defAny.type === "optional";
            current = defAny.innerType;
            if (!description) description = current.description;
            continue;
        }
        break;
    }

    return { schema: current, optional, description };
}

/** A field the platform writes, never the merchant (`.describe("system")`,
 *  e.g. the date policy_content's review card stamps): it gets no control. */
export function isSystemField(schema: z.ZodType<unknown>): boolean {
    return unwrap(schema).description === "system";
}

export function isI18nStringShape(shape: Record<string, z.ZodType<unknown>>): boolean {
    const keys = Object.keys(shape).sort().join(",");
    // Match the shape from apps/storefront/sections/_schema.ts — an object
    // with locale keys (en/ar/ku) where every value is an optional string.
    const expected = ["ar", "en", "ku"].sort().join(",");
    if (keys !== expected) return false;
    for (const k of Object.keys(shape)) {
        const inner = unwrap(shape[k]);
        const t = (inner.schema._def as { type?: string }).type;
        if (t !== "string") return false;
    }
    return true;
}

/** What a schema's checks (`.min()`, `.max()`, `.int()`…) say. */
function checksOf(schema: z.ZodType<unknown>): readonly Record<string, unknown>[] {
    const own = schema._zod.def.checks?.map((c) => c._zod.def as unknown as Record<string, unknown>) ?? [];
    // `z.int()` is its own check.
    return schema._zod.def.type === "number" ? [schema._zod.def as unknown as Record<string, unknown>, ...own] : own;
}

/** How few and how many items a list takes. */
function listLimits(list: z.ZodType<unknown>): { min?: number; max?: number } {
    const limits: { min?: number; max?: number } = {};
    for (const c of checksOf(list)) {
        if (c.check === "min_length") limits.min = Number(c.minimum);
        if (c.check === "max_length") limits.max = Number(c.maximum);
    }
    return limits;
}

/** The numbers a field takes. An exclusive bound (`.positive()`) reads as
 *  the nearest whole number inside it. */
function numberLimits(number: z.ZodType<unknown>): { min?: number; max?: number; integer: boolean } {
    const limits: { min?: number; max?: number; integer: boolean } = { min: undefined, max: undefined, integer: false };
    for (const c of checksOf(number)) {
        if (c.check === "greater_than") limits.min = Math.max(limits.min ?? -Infinity, Number(c.value) + (c.inclusive ? 0 : 1));
        if (c.check === "less_than") limits.max = Math.min(limits.max ?? Infinity, Number(c.value) - (c.inclusive ? 0 : 1));
        if (c.check === "number_format" && (c.format === "safeint" || c.format === "int32" || c.format === "uint32")) limits.integer = true;
    }
    return limits;
}

export function inferField(schema: z.ZodType<unknown>): {
    field: FieldShape;
    optional: boolean;
    description?: string;
} {
    const { schema: inner, optional, description } = unwrap(schema);
    const def = inner._def as unknown as Record<string, unknown>;
    const t = def.type as string | undefined;

    switch (t) {
        case "string": {
            // Detect URL via the .url() format check.
            const checks = (def.checks ?? []) as Array<{
                _def?: { format?: string };
                def?: { format?: string };
            }>;
            const isUrl = checks.some((c) => {
                const fmt = c._def?.format ?? c.def?.format;
                return fmt === "url";
            });
            return {
                field: { kind: "string", hint: description, isUrl },
                optional,
                description,
            };
        }
        case "number":
            return { field: { kind: "number", ...numberLimits(inner) }, optional, description };
        case "boolean":
            return { field: { kind: "boolean" }, optional, description };
        case "enum": {
            const entries = def.entries as Record<string, string> | undefined;
            const opts = entries
                ? Object.values(entries)
                : ((def.options ?? []) as string[]);
            return {
                field: { kind: "enum", options: opts },
                optional,
                description,
            };
        }
        case "literal": {
            const values = def.values as unknown[] | undefined;
            return {
                field: { kind: "literal", value: values?.[0] },
                optional,
                description,
            };
        }
        case "array": {
            const element = def.element as z.ZodType<unknown>;
            return {
                field: { kind: "array", element, ...listLimits(inner) },
                optional,
                description,
            };
        }
        case "object": {
            const shape = (inner as unknown as { shape: Record<string, z.ZodType<unknown>> })
                .shape;
            if (isI18nStringShape(shape)) {
                return { field: { kind: "i18n_string" }, optional, description };
            }
            return {
                field: { kind: "object", shape },
                optional,
                description,
            };
        }
        default:
            return { field: { kind: "unknown" }, optional, description };
    }
}


const TITLE_KEYS = ["title", "heading", "headline"];

/** A field's name without its `_i18n` suffix: `eyebrow_i18n` → `eyebrow`. */
function baseKey(k: string): string {
    return k.endsWith("_i18n") ? k.slice(0, -"_i18n".length) : k;
}

/**
 * Fields follow schema order, but the eyebrow (the small line above the
 * title) is often declared late. Move it to sit right before the title so
 * the inspector lists text in the order it reads on the page. Other fields
 * keep their order. Translatable keys (`eyebrow_i18n`, `heading_i18n`)
 * count the same as plain ones.
 */
export function orderTextStack(keys: readonly string[]): string[] {
    const eyebrow = keys.find((k) => baseKey(k) === "eyebrow");
    if (eyebrow === undefined) return [...keys];
    const out = keys.filter((k) => k !== eyebrow);
    const titleAt = out.findIndex((k) => TITLE_KEYS.includes(baseKey(k)));
    if (titleAt === -1) return [...keys];
    out.splice(titleAt, 0, eyebrow);
    return out;
}
