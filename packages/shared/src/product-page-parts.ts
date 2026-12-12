// =====================================================================
// Product page parts — the shop's own list of what a product page holds
// =====================================================================
// One list per shop (product_page_parts), edited by the owner: he adds,
// removes, renames and orders parts, and each part says which products it
// is for (all, or some categories). Four parts are built in and read the
// product's own data (description, note cards, specs, sizes); the rest are
// the owner's own (text, list, table, fixed text) and keep one product's
// content in products.part_values, keyed by the part's id.
//
// Mirrors packages/supabase/migrations/20261212211655_product_page_parts.sql.
// The merchant app and the storefront both read the list through here, so
// "which parts does this product get" has one answer.
// =====================================================================

import { z } from "zod";

export const BUILT_IN_PART_KINDS = ["description", "cards", "specs", "choices"] as const;
export const CUSTOM_PART_KINDS = ["text", "list", "table", "fixed"] as const;
export const PAGE_PART_KINDS = [...BUILT_IN_PART_KINDS, ...CUSTOM_PART_KINDS] as const;

export type BuiltInPartKind = (typeof BUILT_IN_PART_KINDS)[number];
export type CustomPartKind = (typeof CUSTOM_PART_KINDS)[number];
export type PagePartKind = (typeof PAGE_PART_KINDS)[number];

export function isBuiltInPart(kind: PagePartKind): kind is BuiltInPartKind {
  return (BUILT_IN_PART_KINDS as readonly string[]).includes(kind);
}

export const pagePartSchema = z.object({
  id: z.string(),
  kind: z.enum(PAGE_PART_KINDS),
  /** The owner's name; null on a built-in = its own name. */
  name: z.string().nullish().transform((v) => v?.trim() || null),
  /** A fixed-text part's text, the same on every product. */
  body: z.string().nullish().transform((v) => v ?? null),
  /** Categories whose products get the part; null = every product. */
  category_ids: z.array(z.string()).nullish().transform((v) => v ?? null),
  /** On «every product»: categories the part was taken off. A category made later still gets it. */
  hidden_category_ids: z.array(z.string()).nullish().transform((v) => v ?? []),
  position: z.number().nullish().transform((v) => v ?? 0),
  /** Taken off the list; its content stays and comes back with it. */
  removed_at: z.string().nullish().transform((v) => v ?? null),
});

export type PagePart = z.infer<typeof pagePartSchema>;

/** The columns both apps read. */
export const PAGE_PART_COLUMNS = "id, kind, name, body, category_ids, hidden_category_ids, position, removed_at";

/** A built-in part the shop has no row for yet: it is there, for every product. */
export const BUILT_IN_ID_PREFIX = "builtin:";

/** Parse the shop's rows, dropping malformed ones, in the shop's order. */
export function parsePageParts(rows: readonly unknown[]): PagePart[] {
  const out: PagePart[] = [];
  for (const raw of rows) {
    const parsed = pagePartSchema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
  }
  return out.sort((a, b) => a.position - b.position);
}

/**
 * The shop's whole list: its rows, plus any built-in part it has no row for,
 * at the end, for every product. A shop that never edited its list gets the
 * four built-ins in their old order, so its pages look as they always did.
 */
export function withBuiltIns(parts: readonly PagePart[]): PagePart[] {
  const last = parts.reduce((max, p) => Math.max(max, p.position), -1);
  const missing = BUILT_IN_PART_KINDS.filter((kind) => !parts.some((p) => p.kind === kind));
  return [
    ...parts,
    ...missing.map((kind, i) => ({
      id: `${BUILT_IN_ID_PREFIX}${kind}`,
      kind,
      name: null,
      body: null,
      category_ids: null,
      hidden_category_ids: [],
      position: last + 1 + i,
      removed_at: null,
    })),
  ];
}

/** The same row: by id, or a built-in by its kind (a shop holds one of each; a stand-in id has no row yet). */
export const samePart = (a: Pick<PagePart, "id" | "kind">, b: Pick<PagePart, "id" | "kind">): boolean =>
  a.id === b.id || (isBuiltInPart(a.kind) && a.kind === b.kind);

/** A change to the shop's list, made on the list as it is when it is written. */
export type PartsChange = (list: PagePart[]) => PagePart[];

/** The rows a change touched, each at its new place: new, moved, or with any field changed. */
export function changedRows(before: readonly PagePart[], after: readonly PagePart[]): PagePart[] {
  return after.flatMap((p, position) => {
    const was = before.find((b) => samePart(b, p));
    const row = { ...p, position };
    return was && JSON.stringify({ ...was, id: p.id }) === JSON.stringify(row) ? [] : [row];
  });
}

/** True when a part (or a spec field) is for products in this category. */
export function showsForCategory(
  categoryIds: readonly string[] | null | undefined,
  categoryId: string | null | undefined,
): boolean {
  // shortcut: matches the product's own category only. No shop nests categories
  // (12 Dec 2026: 0 of 27 have a parent); match parents too once one does.
  // No list (null, or a field read without the column) = every product.
  return categoryIds == null || (!!categoryId && categoryIds.includes(categoryId));
}

/** True when a part is for products in this category: its list, less the categories it was taken off. */
export function partShows(part: Pick<PagePart, "category_ids" | "hidden_category_ids">, categoryId: string | null | undefined): boolean {
  if (part.category_ids === null && categoryId && part.hidden_category_ids.includes(categoryId)) return false;
  return showsForCategory(part.category_ids, categoryId);
}

/** The parts a product in this category gets, in the shop's order. */
export function partsForCategory(parts: readonly PagePart[], categoryId: string | null | undefined): PagePart[] {
  return withBuiltIns(parts).filter((p) => !p.removed_at && partShows(p, categoryId));
}

/* ─────────────────────────────────────────────────────────────────── */
/* One product's content for the owner's own parts                      */
/* ─────────────────────────────────────────────────────────────────── */

/** text = string, list = string[], table = string[][] (first row = headings). */
export type PartValue = string | string[] | string[][];
export type PartValues = Record<string, PartValue>;

const partValueSchema = z.union([z.string(), z.array(z.string()), z.array(z.array(z.string()))]);

/** products.part_values as stored, keeping only well-shaped entries. */
export function parsePartValues(raw: unknown): PartValues {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: PartValues = {};
  for (const [id, value] of Object.entries(raw)) {
    const parsed = partValueSchema.safeParse(value);
    if (parsed.success) out[id] = parsed.data;
  }
  return out;
}

/** What one of the owner's parts shows on a product. */
export type FilledPart =
  | { id: string; kind: "text"; name: string; text: string }
  | { id: string; kind: "list"; name: string; items: string[] }
  | { id: string; kind: "table"; name: string; rows: string[][] }
  | { id: string; kind: "fixed"; name: string; text: string };

/** A list part's lines, without blank ones. */
export function listItems(value: PartValue | undefined): string[] {
  return Array.isArray(value)
    ? value.flatMap((item) => (typeof item === "string" && item.trim() ? [item.trim()] : []))
    : [];
}

/** A table part's rows, headings first, without rows left blank. */
export function tableRows(value: PartValue | undefined): string[][] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) =>
    Array.isArray(row) && row.some((cell) => cell.trim()) ? [row.map((cell) => cell.trim())] : [],
  );
}

/** A table part's own headings (its body, set once for the shop): every product's table starts with them. */
export function tableHeadings(body: string | null | undefined): string[] {
  return (body ?? "").split(/[,،]/).flatMap((h) => (h.trim() ? [h.trim()] : [])).slice(0, 6);
}

/** One of the owner's parts as a product shows it, or null when it holds nothing. */
export function fillPart(part: PagePart, values: PartValues): FilledPart | null {
  const name = part.name ?? "";
  const value = values[part.id];
  switch (part.kind) {
    case "text": {
      const text = typeof value === "string" ? value.trim() : "";
      return text ? { id: part.id, kind: "text", name, text } : null;
    }
    case "list": {
      const items = listItems(value);
      return items.length > 0 ? { id: part.id, kind: "list", name, items } : null;
    }
    case "table": {
      // Headings and at least one row: headings alone say nothing.
      const rows = tableRows(value);
      return rows.length > 1 ? { id: part.id, kind: "table", name, rows } : null;
    }
    case "fixed": {
      const text = part.body?.trim() ?? "";
      return text ? { id: part.id, kind: "fixed", name, text } : null;
    }
    default:
      return null;
  }
}

/**
 * Where one of the owner's parts sits on the store page. The page's design
 * places the built-ins (specs are a section of their own, sizes sit in the
 * order form), so a part follows the built-in above it in the list: above
 * the description, right under it, or after the note cards.
 */
export type PartPlace = "top" | "description" | "end";
export type PlacedPart = FilledPart & { at: PartPlace };

/** A product's store page, as the shop's list shapes it. */
export interface StorePageParts {
  /** Built-in parts taken off this product's page. Sizes always stay: the shopper picks one to order. */
  hidden: Array<"description" | "cards" | "specs">;
  /** The shop's own names for the built-ins it renamed. */
  names: Partial<Record<"description" | "cards" | "specs", string>>;
  /** The owner's own parts that hold something, in the shop's order. */
  custom: PlacedPart[];
}

export function storePageParts(
  parts: readonly PagePart[],
  categoryId: string | null | undefined,
  values: PartValues,
): StorePageParts {
  const live = partsForCategory(parts, categoryId);
  const has = (kind: PagePartKind) => live.some((p) => p.kind === kind);
  const names: StorePageParts["names"] = {};
  const custom: PlacedPart[] = [];
  let at: PartPlace = "top";
  for (const p of live) {
    if (p.kind === "description" || p.kind === "cards" || p.kind === "specs") {
      if (p.name) names[p.kind] = p.name;
    }
    if (isBuiltInPart(p.kind)) {
      at = p.kind === "description" ? "description" : "end";
      continue;
    }
    const filled = fillPart(p, values);
    if (filled) custom.push({ ...filled, at });
  }
  return { hidden: (["description", "cards", "specs"] as const).filter((kind) => !has(kind)), names, custom };
}
