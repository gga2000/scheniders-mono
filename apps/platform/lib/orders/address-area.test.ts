import { describe, expect, it } from "vitest";
import { addressArea, addressParts } from "./address-area";

describe("addressArea", () => {
    it("takes the first word as the area", () => {
        expect(addressArea("الكريعات الكويتي قرب حسينية ابي تراب")).toEqual({ area: "الكريعات", rest: "الكويتي قرب حسينية ابي تراب" });
    });

    it("keeps a kind word with the name after it", () => {
        expect(addressArea("محلة 652، زقاق 17، قرب الإعدادية")).toEqual({ area: "محلة 652", rest: "زقاق 17، قرب الإعدادية" });
        expect(addressArea("حي الجهاد")).toEqual({ area: "حي الجهاد", rest: "" });
        expect(addressArea("مدينة الصدر قطاع 9")).toEqual({ area: "مدينة الصدر", rest: "قطاع 9" });
        expect(addressArea("ابو غريب خرنابات فرن باب الحاره")).toEqual({ area: "ابو غريب", rest: "خرنابات فرن باب الحاره" });
    });

    it("stops at a dash or comma", () => {
        expect(addressArea("الدورة- شارع 60")).toEqual({ area: "الدورة", rest: "شارع 60" });
        expect(addressArea("قضاء عنه- شارع ملعب نادي عنه")).toEqual({ area: "قضاء عنه", rest: "شارع ملعب نادي عنه" });
        expect(addressArea("حي، قرب السوق")).toEqual({ area: "حي", rest: "قرب السوق" });
    });

    it("skips a leading city name the card already shows", () => {
        expect(addressArea("بغداد الدوره قرب السوق", "بغداد")).toEqual({ area: "الدوره", rest: "قرب السوق" });
        expect(addressArea("الموصل - الزهور", "الموصل")).toEqual({ area: "الزهور", rest: "" });
        expect(addressArea("بغداد", "بغداد")).toEqual({ area: "بغداد", rest: "" });
    });

    it("handles empty and one-word addresses", () => {
        expect(addressArea("")).toEqual({ area: "", rest: "" });
        expect(addressArea(null)).toEqual({ area: "", rest: "" });
        expect(addressArea("  زيونه  ")).toEqual({ area: "زيونه", rest: "" });
    });
});

describe("addressParts", () => {
    it("splits area, street and landmark", () => {
        expect(addressParts("محلة 385، زقاق 3، قرب مخبز الأمل")).toEqual({ area: "محلة 385", street: "زقاق 3", landmark: "قرب مخبز الأمل" });
        expect(addressParts("الجادرية - قرب جسر الطابقين - نهاية الفرع")).toEqual({ area: "الجادرية", street: "", landmark: "قرب جسر الطابقين - نهاية الفرع" });
        expect(addressParts("تيراوة / شارع 60 مقابل مطعم صمد")).toEqual({ area: "تيراوة", street: "شارع 60", landmark: "مقابل مطعم صمد" });
        expect(addressParts("الكريعات الكويتي قرب حسينية ابي تراب")).toEqual({ area: "الكريعات", street: "الكويتي", landmark: "قرب حسينية ابي تراب" });
    });

    it("leaves addresses without a landmark as they were", () => {
        expect(addressParts("حي المرور")).toEqual({ area: "حي المرور", street: "", landmark: "" });
        expect(addressParts("مدينة الصدر قطاع 9")).toEqual({ area: "مدينة الصدر", street: "قطاع 9", landmark: "" });
        expect(addressParts("")).toEqual({ area: "", street: "", landmark: "" });
    });

    it("does not take a word that only contains a landmark word", () => {
        expect(addressParts("الخلفاء شارع 5")).toEqual({ area: "الخلفاء", street: "شارع 5", landmark: "" });
    });

    it("keeps an address that starts with the landmark word whole", () => {
        expect(addressParts("قرب جامع الرحمن")).toEqual({ area: "قرب", street: "جامع الرحمن", landmark: "" });
    });

    it("skips the city and trims a trailing line break", () => {
        expect(addressParts("بغداد الدوره قرب السوق\n", "بغداد")).toEqual({ area: "الدوره", street: "", landmark: "قرب السوق" });
    });
});
