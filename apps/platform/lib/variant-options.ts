import type { ProductOptionFormData, VariantFormData } from "@/hooks/use-product-editor";

type OptionValues = Record<string, string>;

/**
 * One size as a text to compare by, whatever order its options come in. The
 * database hands them back in its own order, so comparing the raw object never
 * matched a product with two options, and every size was replaced by an empty one.
 */
export function variantKey(values: OptionValues | undefined): string {
    return JSON.stringify(Object.entries(values ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Every combination of the options' values, in the options' order. */
function combinationsOf(options: readonly ProductOptionFormData[]): OptionValues[] {
    const filled = options.filter((o) => o.name.trim() && o.values.length > 0);
    if (filled.length === 0) return [];
    return filled.reduce<OptionValues[]>(
        (acc, option) => acc.flatMap((combo) => option.values.map((value) => ({ ...combo, [option.name]: value }))),
        [{}],
    );
}

/**
 * The sizes under their options' current names. An option that was renamed
 * keeps its values, so a name the sizes no longer find among the options
 * belongs to the new option that holds the same values.
 */
function underCurrentNames(variants: readonly VariantFormData[], options: readonly ProductOptionFormData[]): VariantFormData[] {
    const used = new Map<string, Set<string>>();
    for (const v of variants) {
        for (const [name, value] of Object.entries(v.option_values ?? {})) {
            used.set(name, (used.get(name) ?? new Set()).add(value));
        }
    }
    const names = new Set(options.map((o) => o.name));
    const newcomers = options.filter((o) => o.name.trim() && !used.has(o.name));
    const renamed = new Map<string, string>();
    for (const [name, values] of used) {
        if (names.has(name)) continue;
        const at = newcomers.findIndex((o) => o.values.some((value) => values.has(value)));
        if (at >= 0) renamed.set(name, newcomers.splice(at, 1)[0].name);
    }
    if (renamed.size === 0) return [...variants];
    return variants.map((v) => v.option_values
        ? { ...v, option_values: Object.fromEntries(Object.entries(v.option_values).map(([name, value]) => [renamed.get(name) ?? name, value])) }
        : v);
}

/** The sizes the options make. One that was there keeps its id, price, cost, count, code and photo. */
export function generateVariantCombinations(
    options: readonly ProductOptionFormData[],
    existingVariants: readonly VariantFormData[],
    defaultPrice: number,
    defaultCost: number,
): VariantFormData[] {
    const existing = new Map(
        underCurrentNames(existingVariants, options).filter((v) => v.option_values).map((v) => [variantKey(v.option_values), v]),
    );
    return combinationsOf(options).map((combo) => {
        const name = Object.values(combo).join(" / ");
        const kept = existing.get(variantKey(combo));
        return kept
            ? { ...kept, name, option_values: combo }
            : { name, price: defaultPrice, cost: defaultCost, stock_quantity: 0, sku: "", option_values: combo, is_enabled: true };
    });
}

export interface VariantDiff {
    added: VariantFormData[];
    removed: VariantFormData[];
    unchanged: VariantFormData[];
    hasStockAtRisk: boolean;
    stockAtRiskCount: number;
}

/** What changing the options to these would add, drop and keep. */
export function calculateVariantDiff(
    currentVariants: readonly VariantFormData[],
    newOptions: readonly ProductOptionFormData[],
    defaultPrice: number,
    defaultCost: number,
): VariantDiff {
    const next = generateVariantCombinations(newOptions, currentVariants, defaultPrice, defaultCost);
    const current = underCurrentNames(currentVariants, newOptions);
    const before = new Set(current.map((v) => variantKey(v.option_values)));
    const after = new Set(next.map((v) => variantKey(v.option_values)));
    // A size with no options of its own only goes when every option does.
    const removed = current.filter((v) => (v.option_values || next.length === 0) && !after.has(variantKey(v.option_values)));
    const atRisk = removed.filter((v) => v.stock_quantity > 0).length;
    return {
        added: next.filter((v) => !before.has(variantKey(v.option_values))),
        removed,
        unchanged: next.filter((v) => before.has(variantKey(v.option_values))),
        hasStockAtRisk: atRisk > 0,
        stockAtRiskCount: atRisk,
    };
}
