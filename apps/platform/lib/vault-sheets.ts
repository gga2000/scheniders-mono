import type { Tables } from "@scheniders/supabase";
import { VaultError } from "./vault-progress";
import type { VaultRow } from "./vault-schema";

interface SheetRows {
    orders: Tables<"orders">;
    products: Tables<"products">;
    customers: Tables<"customer_metadata">;
    categories: Tables<"categories">;
    product_options: Tables<"product_options">;
    product_variants: Tables<"product_variants">;
    product_images: Tables<"product_images">;
    product_categories: Tables<"product_categories">;
    product_attribute_values: Tables<"product_attribute_values">;
}

export type SheetTable = keyof SheetRows;

/** The columns of a row whose value is a JSON object or a list. */
type ObjectColumn<Row> = {
    [Column in keyof Row]-?: NonNullable<Row[Column]> extends string | number | boolean ? never : Column;
}[keyof Row];

/**
 * Columns whose value is a JSON object or a list. A spreadsheet cell holds
 * text, and SheetJS silently drops an object or array cell on export, so
 * these are written as JSON text and read back from it. A column missing here
 * is lost in Excel and CSV backups, so the type asks for every one the table has.
 */
const JSON_CELL_COLUMNS: { [Table in SheetTable]: Record<ObjectColumn<SheetRows[Table]>, true> } = {
    orders: {
        items: true, risk_metadata: true, attribution: true, address_issues: true, attention_reasons: true,
        prime_district: true, shopper_edited: true, item_unit_costs: true, shield_snapshot: true,
    },
    products: {
        lightfunnels_aliases: true, gallery_urls: true, feature_cards: true, dimensions_json: true, cost_breakdown_json: true,
        occasions: true, label_warnings: true, part_values: true, scent_notes: true, clip: true,
    },
    customers: { ai_summary: true },
    categories: { page_config: true, page_config_draft: true },
    product_options: { values: true, values_metadata: true },
    product_variants: { dimensions_json: true, option_values: true },
    product_images: {},
    product_categories: {},
    product_attribute_values: { value: true },
};

/** What an empty cell means for a column the store insists on having a value for. */
const EMPTY_CELL_FALLBACK: Partial<Record<string, unknown>> = {
    items: [],
    risk_metadata: {},
};

/** Rows ready for a spreadsheet: every object or list cell becomes JSON text. */
export function toSheetRows(table: SheetTable, rows: readonly VaultRow[]): VaultRow[] {
    const columns = Object.keys(JSON_CELL_COLUMNS[table]);
    return rows.map((row) => {
        const out: VaultRow = { ...row };
        for (const column of columns) {
            const value = row[column];
            if (value !== undefined && value !== null) out[column] = JSON.stringify(value);
        }
        return out;
    });
}

/**
 * Rows read from a spreadsheet: JSON text becomes the object or list again.
 * An empty cell is left out so the store keeps its default (or the live value
 * of a row that exists), except where the column has a required empty value.
 */
export function fromSheetRows(table: SheetTable, rows: readonly VaultRow[]): VaultRow[] {
    const columns = Object.keys(JSON_CELL_COLUMNS[table]);
    return rows.map((row) => {
        const out: VaultRow = { ...row };
        for (const column of columns) {
            const cell = row[column];
            if (cell === undefined || cell === null || cell === "") {
                if (column in EMPTY_CELL_FALLBACK) out[column] = EMPTY_CELL_FALLBACK[column];
                else delete out[column];
            } else if (typeof cell === "string") {
                try {
                    out[column] = JSON.parse(cell);
                } catch {
                    throw new VaultError("damagedExcel", "The Excel file has a damaged JSON column and cannot be restored.");
                }
            }
        }
        return out;
    });
}
