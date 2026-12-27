import { describe, expect, it } from "vitest";
import { suitsShop, WALL_LOOKS } from "@/lib/look-shops/wall-looks";
import { LOOK_CARD_COUNT, lookCardLooks, MORE_LOOKS_SHOWN, moreLookPictures } from "./look-card";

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

describe("moreLookPictures: the fourth tile shows the rest of the wall is there", () => {
    const more = (trades: string[], recommended: string | null) => {
        const three = lookCardLooks(trades, recommended);
        return { three, more: moreLookPictures(trades, three) };
    };

    it("shows six other looks, none of the three on the card, each once", () => {
        for (const trades of [["clothing"], ["perfume"], ["food"], ["booking"], []]) {
            const { three, more: six } = more(trades, null);
            expect(six).toHaveLength(MORE_LOOKS_SHOWN);
            expect(six.some((each) => three.includes(each)), trades.join()).toBe(false);
            expect(new Set(six).size).toBe(six.length);
        }
    });

    it("starts with up to two more looks drawn for the shop's trade", () => {
        const { more: six } = more(["clothing"], "boutique");
        expect(six.slice(0, 2).every((each) => each.suits.includes("clothing"))).toBe(true);
    });

    it("then shows other kinds of shop, one look of each", () => {
        const { three, more: six } = more(["clothing"], "boutique");
        const others = six.slice(2);
        const onCard = new Set(three.map((each) => each.group));
        expect(others.every((each) => !onCard.has(each.group))).toBe(true);
        expect(new Set(others.map((each) => each.group)).size).toBe(others.length);
    });
});
