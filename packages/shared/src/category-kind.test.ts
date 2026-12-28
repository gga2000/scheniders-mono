import { describe, expect, it } from "vitest";
import { namesAKind } from "./category-kind";

describe("namesAKind", () => {
    it.each([
        "وصل جديد", "الأكثر مبيعاً", "الاكثر مبيعا", "عروض", "العروض", "هدايا", "أساسيات", "الأساسيات", "كل المنتجات", " عروض العيد ", "تخفيضات نهاية السنة",
        "New arrivals", "BEST SELLERS", "Best-sellers", "Offers", "Sale up to 50%", "Gifts", "Essentials",
        "نوێ", "زۆرترین فرۆش", "دیاری", "داشکاندن",
        "", "  ",
    ])("«%s» says when or why", (name) => {
        expect(namesAKind(name)).toBe(false);
    });

    it.each([
        "شاشات", "كيبوردات", "عدّة كهربائية", "قص ومنشار", "علب هدايا", "ثلاجات", "عناية بالسيارة", "إكسسوارات", "أجهزة جديدة ومستعملة",
        "Monitors", "Power tools", "New Balance", "Gift boxes", "Salenoid valves", "مێز و کورسی",
    ])("«%s» names a kind of thing", (name) => {
        expect(namesAKind(name)).toBe(true);
    });
});
