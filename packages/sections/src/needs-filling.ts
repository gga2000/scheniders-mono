// =====================================================================
// Sections that draw nothing until the merchant fills them
// =====================================================================
// The library adds these empty on purpose: a made-up quote, partner or photo
// would be a claim the merchant never made. Shoppers see nothing of them; the
// editor's canvas keeps their place, so a merchant who adds one sees where it
// went. `_needs-filling.test.tsx` draws every section and keeps the list.
// =====================================================================

export const NEEDS_FILLING: ReadonlySet<string> = new Set([
  "bento_links",
  "countdown_card",
  "dish_basket",
  "founder_note",
  "hero_color_block",
  "instagram_grid",
  "logo_strip",
  "numbers_stat_strip",
  "outfit_scene",
  "photo_ask",
  "photo_passage",
  "policy_content",
  "press_quotes",
  "route_list",
  "scroll_story",
  "shop_the_look",
  "stage_tape",
  "testimonials_carousel",
  "texture_words",
  "torch_notes",
  "track_photo",
  "video_block",
]);
