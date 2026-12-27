// The settings a look does not use. A look draws the header, the footer or
// the cards its own way, so some of the section's settings have nothing left
// to change there: the store editor leaves those out of the form. Kept apart
// from the drawings in ./index, which the editor never downloads;
// _look-settings.test.tsx draws every look and checks this list both ways.

export type LookSection = "site_header" | "site_footer" | "product_grid";

/** No look uses these. */
const NO_LOOK: Record<LookSection, readonly string[]> = {
  site_header: ["layout", "wordmark_style", "surface", "overlay_cart", "ask_label_i18n", "badge_i18n"],
  site_footer: ["layout", "links_heading_i18n"],
  product_grid: ["card_style", "card_action", "card_stagger", "card_tint", "key_spec_attribute", "scribble_color", "show_discount_badge", "show_stars"],
};

/** Only these looks use the setting. */
const ONLY: Partial<Record<LookSection, Record<string, readonly string[]>>> = {
  site_footer: {
    logo_image_url: ["t1_lapis", "t1_track", "t2_volt", "t2_nightdesk", "t2_enamel", "t2_livery", "t2_workshop"],
  },
  product_grid: {
    eyebrow_i18n: ["t1_boxes", "t1_track"],
  },
};

/** Every look but these uses the setting. */
const EXCEPT: Partial<Record<LookSection, Record<string, readonly string[]>>> = {
  site_footer: {
    show_cod_badge: ["t4_dar", "t4_siniya", "t4_sella", "t4_warda", "t4_daftar", "t5_lens", "t5_paw", "t5_iron", "t5_foam", "t5_deech", "t5_ghatsa", "t5_misam"],
  },
  product_grid: {
    low_stock_threshold: ["t4_siniya", "t4_sella", "t4_warda", "t4_daftar"],
  },
};

/** The settings of a section that at least one look does not use. */
export function settingsSomeLookIgnores(section: LookSection): string[] {
  return [...NO_LOOK[section], ...Object.keys(ONLY[section] ?? {}), ...Object.keys(EXCEPT[section] ?? {})];
}

/** Whether a setting changes nothing in a section that this look draws. */
export function lookIgnores(section: LookSection, setting: string, lookId: string): boolean {
  const only = ONLY[section]?.[setting];
  return NO_LOOK[section].includes(setting) || (only !== undefined && !only.includes(lookId)) || EXCEPT[section]?.[setting]?.includes(lookId) === true;
}
