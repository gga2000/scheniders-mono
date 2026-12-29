import { describe, expect, it } from "vitest";
import { translations } from "@/lib/i18n";
import { orderSourceName } from "./source-name";

const arabic = (key: string, fallback?: string) => translations.ar[key] ?? fallback ?? key;

describe("where an order came from", () => {
    it("names the two apps for a message from Instagram or Facebook, not the ads", () => {
        expect(orderSourceName("meta", arabic)).toBe("إنستا / فيسبوك");
    });
    it("keeps the shared name for every other source", () => {
        expect(orderSourceName("whatsapp", arabic)).toBe(translations.ar["reports.source.name.whatsapp"]);
        expect(orderSourceName("storefront", arabic)).toBe(translations.ar["reports.source.name.storefront"]);
    });
});
