import { describe, expect, it } from "vitest";
import { GIFT_ANONYMOUS_SIGNATURE, GIFT_MESSAGE_MAX } from "@scheniders/shared";
import { buildGiftCardHtml, giftCardSignature } from "./gift-card-print";

describe("gift card print", () => {
    it("prints what the shopper typed as text, never as markup", () => {
        const html = buildGiftCardHtml({
            message: '</div><script>alert(1)</script>كل سنة',
            recipientName: '<img src=x onerror="alert(1)">',
            senderName: "علي",
            anonymous: false,
        });
        expect(html).not.toContain("<script>alert(1)");
        expect(html).not.toContain("<img src=x");
        expect(html).toContain("&lt;/div&gt;&lt;script&gt;alert(1)&lt;/script&gt;كل سنة");
        expect(html).toContain("من: علي");
    });

    it("signs «من شخص يحبك» when the sender hid their name", () => {
        expect(giftCardSignature({ anonymous: true, senderName: "علي" })).toBe(GIFT_ANONYMOUS_SIGNATURE.ar);
        const html = buildGiftCardHtml({ message: "هلا", recipientName: "سارة", senderName: "علي", anonymous: true });
        expect(html).not.toContain("علي");
    });

    it("is an A6 card in the store's display font, and refuses a font name that could break out of CSS", () => {
        const html = buildGiftCardHtml({ message: "هلا", recipientName: "سارة", senderName: "علي", anonymous: false, displayFont: "El Messiri" });
        expect(html).toContain("size:A6 landscape");
        expect(html).toContain('font-family:"El Messiri"');
        const evil = buildGiftCardHtml({ message: "هلا", recipientName: "", senderName: "", anonymous: false, displayFont: 'x";}</style><script>' });
        expect(evil).toContain('font-family:"Reem Kufi"');
        expect(evil).not.toContain("<script>");
    });

    it("prints at most 140 characters", () => {
        const html = buildGiftCardHtml({ message: "ورد ".repeat(80), recipientName: "", senderName: "", anonymous: true });
        const msg = html.match(/<div class="msg" dir="auto">([\s\S]*?)<\/div>/)?.[1] ?? "";
        expect(Array.from(msg).length).toBeLessThanOrEqual(GIFT_MESSAGE_MAX);
    });
});
