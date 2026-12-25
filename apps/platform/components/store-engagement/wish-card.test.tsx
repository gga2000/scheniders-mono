import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { ShopperWish } from "@/hooks/use-shopper-messages";
import { groupWishes } from "@/lib/wish-groups";
import { WishCard } from "./wish-card";

const wish = (id: string, wanted: string, over: Partial<ShopperWish> = {}): ShopperWish => ({
    id, wanted, searched: wanted, phone: null, handled_at: null, created_at: "2026-12-25T08:00:00Z", ...over,
});
const wishes = [
    wish("a", "سوفاج ديور", { phone: "07740070007", searched: "سوفاج" }),
    wish("b", "بخور كمبودي"),
    wish("c", "سوفاج  ديور ", { phone: "07740070008" }),
    wish("d", "سوفاج ديور"),
];

afterEach(cleanup);

describe("requests for the same thing", () => {
    it("are one group, standing where its newest request stood", () => {
        expect(groupWishes(wishes).map((group) => group.map((w) => w.id))).toEqual([["a", "c", "d"], ["b"]]);
    });

    it("are one card: each shopper is told by themselves, and one press closes them all", () => {
        const onTell = vi.fn();
        const onDone = vi.fn();
        const [group] = groupWishes(wishes);
        render(
            <LanguageProvider>
                <WishCard wishes={group} canEdit busy={false} onTell={onTell} onDone={onDone} onRemove={vi.fn()} />
            </LanguageProvider>,
        );
        expect(screen.getByText("طلبوه 3")).toBeTruthy();
        expect(screen.getByText("دوّر على: سوفاج")).toBeTruthy();
        expect(screen.getByText("ما ترك رقم")).toBeTruthy();
        const tell = screen.getAllByRole("button", { name: "خبره صار عدنا" });
        expect(tell).toHaveLength(2);
        fireEvent.click(tell[1]);
        expect(onTell).toHaveBeenCalledWith(wishes[2]);
        fireEvent.click(screen.getByRole("button", { name: "خلص" }));
        expect(onDone).toHaveBeenCalledWith(true);
    });
});
