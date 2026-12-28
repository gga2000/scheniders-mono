/**
 * Upsert options for writing several attribute definitions in one request.
 * PostgREST sends one column list for the whole batch (every key any row
 * has) and, by default, fills a key a row leaves out with NULL. Ready sets
 * and content packs leave out `is_filterable`, `display_order` and the rest
 * on purpose, because the table has defaults for them; a batch that mixed
 * rows with and without `is_filterable` failed on its NOT NULL constraint,
 * and new clothing and electronics shops got no starter attributes
 * (SCHENIDERS-2V). `defaultToNull: false` sends `Prefer: missing=default`,
 * so a left-out key takes the column's default.
 */
export const ATTRIBUTE_DEFS_UPSERT = {
    onConflict: "tenant_id,key",
    ignoreDuplicates: true,
    defaultToNull: false,
} as const;
