// The deal page's copy when the store has none of its own stored (the
// section's deal_* props are optional and not seeded).

/** The deal page's copy as shipped: the merchant's words for the Envoy deal
 *  this layout was designed around. */
export const DEAL_COPY_DEFAULTS = {
  deal_badge_i18n: { ar: "عرض نهاية السنة", en: "Year-end offer" },
  deal_eyebrow_i18n: { ar: "عرض خاص لأنك طلبت هسه، وبس بهالصفحة", en: "Only because you just ordered, and only on this page" },
  deal_headline_i18n: { ar: "حصّل هذا العطر بأقل من سعر الجملة!", en: "Get this perfume for less than wholesale!" },
  deal_store_price_label_i18n: { ar: "سعر المتجر بعرض نهاية السنة", en: "Store price in the year-end offer" },
  deal_hook_title_i18n: { ar: "«شنو عطرك؟»", en: "“What are you wearing?”" },
  deal_accept_label_i18n: { ar: "ضيف {name} لطلبي بـ {price}", en: "Add {name} to my order for {price}" },
  deal_last_sub_i18n: { ar: "بأقل من سعر الجملة، بعرض نهاية السنة", en: "Less than wholesale, in the year-end offer" },
} as const;
