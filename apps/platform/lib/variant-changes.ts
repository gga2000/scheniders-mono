import { variantKey } from "@/lib/variant-options";
import type { VariantFormData } from "@/hooks/use-product-editor";

export type VariantPatch = Partial<Pick<VariantFormData, "name" | "price" | "cost" | "sku" | "option_values" | "image_url" | "is_enabled">>;

/** The fields of a loaded variant the editor changed; cost only when the user may see it. */
export function variantChanges(before: VariantFormData | undefined, after: VariantFormData, showCost: boolean): VariantPatch {
    const patch: VariantPatch = {};
    if (!before || before.name !== after.name) patch.name = after.name;
    if (!before || before.price !== after.price) patch.price = after.price;
    // Spaces around a SKU are never meant: saved trimmed, like the product SKU.
    if (!before || before.sku.trim() !== after.sku.trim()) patch.sku = after.sku.trim();
    if (!before || variantKey(before.option_values) !== variantKey(after.option_values)) {
        patch.option_values = after.option_values;
    }
    if (!before || (before.image_url ?? "") !== (after.image_url ?? "")) patch.image_url = after.image_url;
    if (!before || (before.is_enabled ?? true) !== (after.is_enabled ?? true)) patch.is_enabled = after.is_enabled ?? true;
    if (showCost && (!before || before.cost !== after.cost)) patch.cost = after.cost;
    return patch;
}
