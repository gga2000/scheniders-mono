// What the product page asks for because of the look the store wears. Lists,
// because the page must not load the templates: size-looks.test.ts reads them
// back from the templates.

/** The looks whose own pages draw products to scale from the size typed on them (a section with `drawsSize`): the page asks for the size in the open. */
export const LOOKS_THAT_DRAW_SIZES: ReadonlySet<string> = new Set(["showroom", "t2_enamel", "t4_dar"]);

/** The details each look has a place for (look-details.ts), by key. */
export const LOOK_DETAIL_KEYS: Readonly<Record<string, readonly string[]>> = {
    t1_lapis: ["karat", "metal", "weight", "stone"],
    t2_volt: ["brand", "storage", "condition", "warranty_months", "battery_mah", "screen_in"],
    t2_nightdesk: ["cpu", "ram_gb", "storage_gb", "screen_in", "refresh_hz", "weight_g", "connection"],
    t2_enamel: ["capacity_l", "load_kg", "power_w", "noise_db", "warranty"],
    t2_livery: ["fits_car", "voltage_v", "power_w", "material", "pieces"],
    t2_workshop: ["works_on", "power_w", "voltage_v", "size", "material", "pieces"],
    t5_lens: ["frame_size", "frame", "lens"],
    t5_paw: ["weight", "flavour", "material"],
    t5_iron: ["weight", "material", "dimensions"],
    t5_foam: ["volume", "scent", "material"],
    t5_deech: ["case_width", "water", "strap"],
    t5_ghatsa: ["case_width", "water", "strap"],
    t5_misam: ["case_width", "water", "strap"],
};

/** The details these looks have a place for and the shop's list lacks: the page offers them. */
export function missingLookDetails(looks: readonly string[], shopList: readonly { key: string }[]): string[] {
    const have = new Set(shopList.map((detail) => detail.key));
    return [...new Set(looks.flatMap((look) => LOOK_DETAIL_KEYS[look] ?? []))].filter((key) => !have.has(key));
}
