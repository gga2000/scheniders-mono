import { expect, it } from "vitest";
import type { RefundOrderRow } from "@/hooks/use-refund-analytics";
import { returnReasons } from "./return-reasons";

const row = (id: string, reason: string | null, price: number) => ({ id, reason, price }) as RefundOrderRow;

it("counts written reasons, the most common first, and hands back the returns with none", () => {
    const { reasons, missing } = returnReasons([
        row("1", "مكسور", 10), row("2", "غير رأيه", 50), row("3", " مكسور ", 20), row("4", null, 5), row("5", "  ", 5),
    ]);
    expect(reasons).toEqual([{ reason: "مكسور", count: 2, value: 30 }, { reason: "غير رأيه", count: 1, value: 50 }]);
    expect(missing.map((r) => r.id)).toEqual(["4", "5"]);
});
