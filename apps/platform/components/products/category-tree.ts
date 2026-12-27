import type { Category } from "@/types/product";

/** The shop's categories in its own order, each under its parent. One whose parent is gone stands at the top. */
export function categoryTree(categories: readonly Category[]): { category: Category; depth: number }[] {
    const known = new Set(categories.map((c) => c.id));
    const byParent = new Map<string | null, Category[]>();
    for (const c of categories) {
        const key = c.parent_id ?? null;
        byParent.set(key, [...(byParent.get(key) ?? []), c]);
    }
    for (const list of byParent.values()) list.sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0) || a.name.localeCompare(b.name));
    const rows: { category: Category; depth: number }[] = [];
    const visit = (parent: string | null, depth: number) => {
        for (const category of byParent.get(parent) ?? []) {
            rows.push({ category, depth });
            visit(category.id, depth + 1);
        }
    };
    visit(null, 0);
    for (const category of categories) {
        if (category.parent_id && !known.has(category.parent_id)) rows.push({ category, depth: 0 });
    }
    return rows;
}
