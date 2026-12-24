import { describe, expect, it } from "vitest";
import { ar } from "@/lib/i18n-order-whatsapp";
import { en } from "@/lib/i18n-order-whatsapp.en";
import { CUSTOMER_REPLY_REASONS, contradictingReply, openReplyReasons } from "./customer-reply-flags";

describe("customer reply flags", () => {
    it("a press contradicts only the statuses that say the opposite", () => {
        expect(contradictingReply("cancelled", "in_transit")).toBe("reply_wants_cancel");
        expect(contradictingReply("confirmed", "no_response")).toBe("reply_wants_confirm");
        expect(contradictingReply("confirmed", "in_transit")).toBeNull();
        expect(contradictingReply("cancelled", "delivered")).toBeNull();
    });

    it("the card stops saying it once the order moves past it", () => {
        const flagged = { needs_attention: true, attention_reasons: ["duplicate_order", "reply_wants_cancel"] };
        expect(openReplyReasons({ ...flagged, status: "confirmed" })).toEqual(["reply_wants_cancel"]);
        expect(openReplyReasons({ ...flagged, status: "cancelled" })).toEqual([]);
        expect(openReplyReasons({ ...flagged, needs_attention: false, status: "confirmed" })).toEqual([]);
    });

    it("every reason is said in both languages, on the card, its tip and the bell", () => {
        for (const words of [ar, en]) {
            for (const r of CUSTOMER_REPLY_REASONS) {
                for (const key of [`orders.card.attn.${r}`, `orders.card.attn.${r}.tip`, `notifications.reply.${r}`]) expect(words[key], key).toBeTruthy();
            }
        }
    });
});
