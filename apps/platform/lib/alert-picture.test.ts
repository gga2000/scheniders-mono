import { describe, expect, it } from "vitest";
import { alertPicture } from "../../../supabase/functions/_shared/alert-picture";

describe("phone alert picture", () => {
    it("asks the merchant app for a small copy of a stored photo", () => {
        const url = "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/products/a b.png";
        const small = new URL(alertPicture(url, "https://app.usefermi.com"));
        expect(small.origin + small.pathname).toBe("https://app.usefermi.com/_next/image");
        expect(small.searchParams.get("url")).toBe(url);
        expect(small.searchParams.get("w")).toBe("256");
    });

    it("leaves a photo from anywhere else as it is", () => {
        const url = "https://cdn.example.com/a.png";
        expect(alertPicture(url, "https://app.usefermi.com")).toBe(url);
    });
});
