import { governorateLabel } from "@scheniders/shared";

/** Where a shop is: «بغداد، الكرادة». */
export function shopPlace(shop: { city: string | null; area: string | null }, language: string): string {
    return [shop.city && governorateLabel(shop.city, language), shop.area].filter(Boolean).join(language === "ar" ? "، " : ", ");
}
