import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));

import { discountForTotal, OrderWindowTotal } from "./order-window-total";

afterEach(cleanup);

describe("discountForTotal", () => {
    it("turns the gap to the full price into the discount", () => {
        expect(discountForTotal(65_000, 68_750, 0)).toBe(3_750);
        expect(discountForTotal(70_000, 68_750, 5_000)).toBe(3_750);
    });

    it("never goes below nothing or above the products", () => {
        expect(discountForTotal(80_000, 68_750, 0)).toBe(0);
        expect(discountForTotal(2_000, 68_750, 5_000)).toBe(68_750);
    });
});

describe("OrderWindowTotal", () => {
    it("takes a typed total on Enter as the discount, and Escape changes nothing", () => {
        const onDiscount = vi.fn();
        render(<OrderWindowTotal total={68_750} subtotal={68_750} delivery={0} onDiscount={onDiscount} />);

        fireEvent.click(screen.getByTitle("orderWindow.total.editHint"));
        const box = screen.getByLabelText("orderWindow.total.edit");
        fireEvent.change(box, { target: { value: "65,000" } });
        fireEvent.keyDown(box, { key: "Enter" });
        expect(onDiscount).toHaveBeenCalledWith(3_750);

        fireEvent.click(screen.getByTitle("orderWindow.total.editHint"));
        fireEvent.change(screen.getByLabelText("orderWindow.total.edit"), { target: { value: "1" } });
        fireEvent.keyDown(screen.getByLabelText("orderWindow.total.edit"), { key: "Escape" });
        expect(onDiscount).toHaveBeenCalledTimes(1);
    });
});
