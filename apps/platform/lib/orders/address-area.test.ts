import { describe, expect, it } from "vitest";
import { addressArea } from "./address-area";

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
