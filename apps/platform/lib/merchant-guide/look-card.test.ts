import { describe, expect, it } from "vitest";
import { suitsShop, WALL_LOOKS } from "@/lib/look-shops/wall-looks";
import { LOOK_CARD_COUNT, lookCardLooks } from "./look-card";

const ids = (trades: string[], recommended: string | null) => lookCardLooks(trades, recommended).map((look) => look.id);
const look = (id: string) => {
    const found = WALL_LOOKS.find((each) => each.id === id);
    if (!found) throw new Error(`no look ${id}`);
    return found;
};

describe("lookCardLooks: three looks for what the shop sells (Ali, 25 Dec)", () => {
    it("leads with the look recommended for the trade, then the ones drawn for it", () => {
        const three = ids(["clothing"], "boutique");
        expect(three).toHaveLength(LOOK_CARD_COUNT);
        expect(three[0]).toBe("boutique");
        for (const id of three) expect(look(id).suits).toContain("clothing");
    });

    it("never offers a look drawn for another trade", () => {
        for (const trade of ["clothing", "perfume", "food", "home", "toys", "electronics", "booking"]) {
            for (const id of ids([trade], null)) {
                const each = look(id);
                expect(suitsShop(each, [trade]) || each.group === "any", `${id} for ${trade}`).toBe(true);
            }
        }
    });

    it("fills a trade with few looks of its own with the looks made for any shop", () => {
        const three = ids(["booking"], "booking");
        expect(three).toHaveLength(LOOK_CARD_COUNT);
        expect(three[0]).toBe("booking");
        expect(three.slice(1).every((id) => look(id).group === "any")).toBe(true);
    });

    it("gives a shop that never said what it sells three looks made for any shop", () => {
        const three = ids([], null);
        expect(three).toHaveLength(LOOK_CARD_COUNT);
        expect(three.every((id) => look(id).group === "any")).toBe(true);
    });

    it("puts the looks of the shop's main trade before those of its other trades", () => {
        const three = ids(["food", "gifts"], "menu");
        expect(three[0]).toBe("menu");
        for (const id of three) expect(look(id).suits).toContain("food");
    });

    it("reaches a second trade's looks when the main one has too few", () => {
        const three = ids(["booking", "gifts"], "booking");
        expect(three[0]).toBe("booking");
        for (const id of three.slice(1)) expect(look(id).suits).toContain("gifts");
    });
});
