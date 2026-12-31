import type { I18nString } from "./types/store-config-v2";

/**
 * What a shop sells («شنو تبيع؟»), by id, in the order the sign-up asks. The
 * same list as the tenants_business_types_known CHECK in the database.
 */
export const BUSINESS_TYPE_LABELS = {
    clothing: { ar: "ملابس وأحذية وجنط", en: "Clothes, shoes & bags" },
    perfume: { ar: "عطور", en: "Perfume" },
    beauty: { ar: "مكياج وعناية", en: "Makeup & skincare" },
    electronics: { ar: "موبايلات وإلكترونيات", en: "Phones & electronics" },
    home: { ar: "أثاث وأدوات منزلية", en: "Furniture & home" },
    car: { ar: "إكسسوارات سيارات", en: "Car accessories" },
    toys: { ar: "ألعاب وأطفال", en: "Toys & kids" },
    books: { ar: "كتب وقرطاسية", en: "Books & stationery" },
    accessories: { ar: "ساعات وإكسسوارات", en: "Watches & accessories" },
    food: { ar: "أكل وقهوة وحلويات", en: "Food, coffee & sweets" },
    gifts: { ar: "ورد وهدايا", en: "Flowers & gifts" },
    booking: { ar: "صالون أو عيادة (مواعيد)", en: "Salon or clinic (appointments)" },
    other: { ar: "شي ثاني", en: "Something else" },
} as const satisfies Record<string, I18nString>;
