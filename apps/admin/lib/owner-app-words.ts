/*
 * The names on the shop owner's own screen, for the lines staff read out on a
 * call or send on WhatsApp. An owner looks for the word they were told, so
 * owner-app-words.test.ts holds each one to the owner app's own files.
 */
export const OWNER_APP = {
  products: { en: "Products", ar: "المنتجات" },
  addProduct: { en: "Add Product", ar: "إضافة منتج" },
  store: { en: "Store", ar: "المتجر" },
  storeEditor: { en: "Store Editor", ar: "محرر المتجر" },
  brand: { en: "Style & branding", ar: "هوية العلامة" },
  deliveryFees: { en: "Delivery fees", ar: "أجور التوصيل" },
  publish: { en: "Publish", ar: "نشر" },
  prime: { en: "Prime", ar: "برايم" },
  settings: { en: "Settings", ar: "الإعدادات" },
  planAndWallet: { en: "Plan & wallet", ar: "الباقة والمحفظة" },
} as const;

/** Where an owner tops their wallet up, as a WhatsApp text points to it. */
export const WALLET_PAGE_AR = `${OWNER_APP.settings.ar} ← ${OWNER_APP.planAndWallet.ar}`;
