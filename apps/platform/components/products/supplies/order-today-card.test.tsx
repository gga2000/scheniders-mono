// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { Product } from "@/lib/supabase";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, unknown>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "ar" }),
    useTextDir: () => "rtl",
}));

import { OrderTodayCard } from "./order-today-card";

const supply = (id: string, stock: number, usage = 30): Product =>
    ({ id, name: id, is_supply: true, stock_quantity: stock, reserved_quantity: 0, reorder_point: 10, times_sold_30d: usage, suppliers: [{ supplier_name: "Acme", is_primary: true, lead_time_days: 5 }] }) as unknown as Product;

afterEach(cleanup);

describe("order today", () => {
    it("lists only what needs ordering, what is out first and then soonest to run out", () => {
        const { getAllByRole, queryByText } = render(
            <OrderTodayCard supplies={[supply("box", 6), supply("tape", 2), supply("bags", 0), supply("ribbon", 500)]} needsOrderIds={new Set(["box", "tape", "bags"])} onOpenSupply={vi.fn()} onOrder={vi.fn()} />,
        );
        const rows = getAllByRole("listitem").map((li) => li.textContent ?? "");
        expect(rows.map((r) => /bags|tape|box/.exec(r)?.[0])).toEqual(["bags", "tape", "box"]);
        expect(rows[0]).toContain("supplies.ot.out");
        expect(queryByText("ribbon")).toBeNull();
    });

    it("orders them all from one button", () => {
        const order = vi.fn();
        const { getByText } = render(<OrderTodayCard supplies={[supply("box", 6), supply("tape", 2)]} needsOrderIds={new Set(["box", "tape"])} onOpenSupply={vi.fn()} onOrder={order} />);
        fireEvent.click(getByText("supplies.ot.all 2"));
        expect(order).toHaveBeenCalledTimes(1);
    });

    it("says so when there is nothing to order", () => {
        const { getByTestId } = render(<OrderTodayCard supplies={[supply("ribbon", 500)]} needsOrderIds={new Set()} onOpenSupply={vi.fn()} onOrder={vi.fn()} />);
        expect(getByTestId("supplies-order-today-clear").textContent).toBe("supplies.ot.none");
    });
});
