import { expect, it } from "vitest";
import type { RefundOrderRow } from "@/hooks/use-refund-analytics";
import { returnBreakdown } from "./return-breakdown";

const row = (id: string, over: Partial<RefundOrderRow>) => ({ id, price: 10, governorate: "بغداد", lines: [], in_period: true, ...over }) as RefundOrderRow;

it("counts written reasons, the most common first, and hands back the returns with none", () => {
    const { reasons, missing } = returnBreakdown([
        row("1", { reason: "مكسور" }), row("2", { reason: "غير رأيه", price: 50 }), row("3", { reason: " مكسور ", price: 20 }), row("4", {}), row("5", { reason: "  " }),
    ]);
    expect(reasons).toEqual([{ name: "مكسور", count: 2, value: 30 }, { name: "غير رأيه", count: 1, value: 50 }]);
    expect(missing.map((r) => r.id)).toEqual(["4", "5"]);
});

it("does not take the database's words on a part-delivered order for a reason", () => {
    const { reasons, missing } = returnBreakdown([row("split", { reason: "Partial Return" })]);
    expect(reasons).toEqual([]);
    expect(missing).toHaveLength(1);
});

it("counts an open return from before the period in none of the boxes, and still asks for its reason", () => {
    const { cameBack, reasons, products, cities, missing } = returnBreakdown([
        row("old", { in_period: false, reason: "مكسور", lines: [{ name: "عطر", value: 9 }] }),
        row("older", { in_period: false }),
    ]);
    expect({ cameBack, reasons, products, cities }).toEqual({ cameBack: 0, reasons: [], products: [], cities: [] });
    expect(missing.map((r) => r.id)).toEqual(["older"]);
});

it("ranks products and cities by how many returns they were in, not by their money", () => {
    const cheap = { name: "عيّنة", value: 1 };
    const { products, cities } = returnBreakdown([
        row("1", { lines: [cheap, cheap] }), row("2", { lines: [cheap] }), row("3", { lines: [{ name: "عطر", value: 90 }], governorate: "البصرة" }),
    ]);
    expect(products).toEqual([{ name: "عيّنة", count: 2, value: 3 }, { name: "عطر", count: 1, value: 90 }]);
    expect(cities.map((c) => [c.name, c.count])).toEqual([["بغداد", 2], ["البصرة", 1]]);
});
