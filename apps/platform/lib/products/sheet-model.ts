import type { Product } from "@/lib/supabase";
import { parseWholeNumber } from "@/lib/utils";

// «جدول تعديل»: many products typed into like a sheet. Pure: what was typed and
// not saved yet, each cell with the value it replaces, so the save can refuse
// a cell someone else changed meanwhile, and undo is the same save turned
// around (save_product_sheet).

export interface SheetValues {
    price: number;
    /** Null = no cost on file. */
    cost: number | null;
    stock: number;
    is_visible: boolean;
}
export type SheetField = keyof SheetValues;
/** The columns a number is typed in, left to right. */
export const NUMBER_FIELDS = ["price", "cost", "stock"] as const;
export type NumberField = (typeof NUMBER_FIELDS)[number];

type Cell<F extends SheetField> = { was: SheetValues[F]; now: SheetValues[F] };
export type RowEdit = { [F in SheetField]?: Cell<F> };
export type SheetEdits = Readonly<Record<string, RowEdit>>;

/** The most products one save takes. */
export const SHEET_LIMIT = 500;
/** The most pieces the database takes in a stock cell. */
const STOCK_MAX = 1_000_000;

export interface SheetRights {
    /** products.manage: price and cost. */
    manage: boolean;
    /** products.edit: stock, and shown or hidden. */
    edit: boolean;
}

export const sheetValues = (p: Pick<Product, "price" | "cost" | "stock_quantity" | "is_visible">): SheetValues => ({
    price: p.price,
    // 0 and empty both mean "no cost on file".
    cost: p.cost || null,
    stock: p.stock_quantity,
    // Empty reads as shown, as on the product's page.
    is_visible: p.is_visible !== false,
});

/**
 * Whether this person may type in this cell. Something sold by weight takes
 * its numbers in kilos on its own page, and a product in sizes keeps its stock
 * per size.
 */
export function canType(p: Pick<Product, "sell_unit" | "stock_by_size">, field: SheetField, rights: SheetRights): boolean {
    if (field === "is_visible") return rights.edit;
    if (p.sell_unit) return false;
    if (field === "stock") return rights.edit && !p.stock_by_size;
    return rights.manage;
}

/** Types a value into a cell. Typing the value it had takes the change away. */
export function typeCell<F extends SheetField>(edits: SheetEdits, product: Product, field: F, now: SheetValues[F]): SheetEdits {
    if (field === "stock" && Number(now) > STOCK_MAX) return edits;
    const row: RowEdit = { ...edits[product.id] };
    const was = (row[field] as Cell<F> | undefined)?.was ?? sheetValues(product)[field];
    delete row[field];
    if (now !== was) Object.assign(row, { [field]: { was, now } });
    const next = { ...edits, [product.id]: row };
    if (Object.keys(row).length === 0) delete next[product.id];
    return next;
}

/** The row as it reads now: what was typed, over what is saved. */
export function rowNow(product: Product, edit: RowEdit | undefined): SheetValues {
    const saved = sheetValues(product);
    return {
        price: edit?.price?.now ?? saved.price,
        cost: edit?.cost ? edit.cost.now : saved.cost,
        stock: edit?.stock?.now ?? saved.stock,
        is_visible: edit?.is_visible?.now ?? saved.is_visible,
    };
}

export const changeCount = (edits: SheetEdits): number => Object.values(edits).reduce((sum, row) => sum + Object.keys(row).length, 0);

/** A price that was emptied: the save waits for a number. */
export const missingPrices = (edits: SheetEdits): string[] => Object.keys(edits).filter((id) => edits[id].price?.now === 0);

export type SheetRow = { id: string; was: Partial<SheetValues>; now: Partial<SheetValues> };

export const sheetRows = (edits: SheetEdits): SheetRow[] =>
    Object.entries(edits).map(([id, row]) => ({
        id,
        was: Object.fromEntries(Object.entries(row).map(([field, cell]) => [field, cell.was])),
        now: Object.fromEntries(Object.entries(row).map(([field, cell]) => [field, cell.now])),
    }));

export const undoRows = (rows: readonly SheetRow[]): SheetRow[] => rows.map(({ id, was, now }) => ({ id, was: now, now: was }));

/** After someone else saved: what was typed stays, over the values as they are now. */
export function rebase(edits: SheetEdits, products: readonly Product[]): SheetEdits {
    const byId = new Map(products.map((p) => [p.id, p]));
    let next: SheetEdits = {};
    for (const [id, row] of Object.entries(edits)) {
        const product = byId.get(id);
        if (!product) continue;
        if (row.price) next = typeCell(next, product, "price", row.price.now);
        if (row.cost) next = typeCell(next, product, "cost", row.cost.now);
        if (row.stock) next = typeCell(next, product, "stock", row.stock.now);
        if (row.is_visible) next = typeCell(next, product, "is_visible", row.is_visible.now);
    }
    return next;
}

/** Cells copied from Excel, pasted from one cell on: down the rows and across the number columns. Null when it is a single value. */
export function pasteCells(edits: SheetEdits, rows: readonly Product[], from: { row: number; field: NumberField }, text: string, rights: SheetRights): SheetEdits | null {
    const lines = text.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((line) => line.split("\t"));
    if (lines.length === 1 && lines[0].length === 1) return null;
    const first = NUMBER_FIELDS.indexOf(from.field);
    let next = edits;
    lines.forEach((cells, down) => {
        const product = rows[from.row + down];
        if (!product) return;
        cells.forEach((cell, across) => {
            const field = NUMBER_FIELDS[first + across];
            const value = parseWholeNumber(cell);
            if (field === undefined || value === null || !canType(product, field, rights)) return;
            next = typeCell(next, product, field, field === "cost" ? value || null : value);
        });
    });
    return next;
}
