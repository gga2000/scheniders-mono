import { describe, expect, it } from "vitest";
import { deskRows, getQueueFlags, groupForPacking, hasBlockingFlag, packKey, tickedOnDesk, type PackGroup } from "./dispatch-queue";
import type { OrderItem } from "@/lib/supabase";

const NOW = new Date("2026-10-31T09:00:00Z").getTime();
const base = { print_count: 0, scheduled_date: null, phone: "07701234567", address_details: "Street 4", city: "Baghdad" };

describe("getQueueFlags", () => {
    it("flags nothing for a complete, unprinted, unscheduled order", () => {
        const flags = getQueueFlags(base, NOW);
        expect(flags).toEqual({ reprint: false, scheduledLater: false, missingPhone: false, missingAddress: false });
        expect(hasBlockingFlag(flags)).toBe(false);
    });

    it("flags reprints, later schedules and missing contact data", () => {
        const flags = getQueueFlags(
            { ...base, print_count: 2, scheduled_date: "2026-11-05", phone: " ", city: "" },
            NOW,
        );
        expect(flags.reprint).toBe(true);
        expect(flags.scheduledLater).toBe(true);
        expect(flags.missingPhone).toBe(true);
        expect(flags.missingAddress).toBe(true);
        expect(hasBlockingFlag(flags)).toBe(true);
    });

    it("does not treat an order scheduled for today as later", () => {
        expect(getQueueFlags({ ...base, scheduled_date: "2026-10-31" }, NOW).scheduledLater).toBe(false);
    });
});

describe("tickedOnDesk", () => {
    it("ticks every order that can ship today", () => {
        expect(tickedOnDesk({ ...base, is_test: false }, false, NOW)).toBe(true);
        expect(tickedOnDesk({ ...base, is_test: false, scheduled_date: "2026-11-05" }, false, NOW)).toBe(false);
        expect(tickedOnDesk({ ...base, is_test: false, phone: "" }, false, NOW)).toBe(false);
    });

    it("leaves an order whose customer asked to cancel unticked until someone answers", () => {
        expect(tickedOnDesk({ ...base, is_test: false, shopper_request: "cancel" }, false, NOW)).toBe(false);
        expect(tickedOnDesk({ ...base, is_test: false, shopper_request: null }, false, NOW)).toBe(true);
    });

    it("while the guide practises on the desk, ticks the practice orders only, never a real one", () => {
        expect(tickedOnDesk({ ...base, is_test: true }, true, NOW)).toBe(true);
        expect(tickedOnDesk({ ...base, is_test: false }, true, NOW)).toBe(false);
        expect(tickedOnDesk({ ...base }, true, NOW)).toBe(false);
    });
});

const line = (name: string, quantity = 1) => ({ name, quantity, price: 1000 }) as OrderItem;
const pack = (id: string, items: OrderItem[], extra: { is_return?: boolean; is_replacement?: boolean } = {}) => ({
    id,
    items,
    is_return: extra.is_return ?? false,
    is_replacement: extra.is_replacement ?? false,
});

describe("packKey", () => {
    it("puts a one-piece order in its product's group", () => {
        expect(packKey(pack("a", [line("فيوجن")]))).toEqual({ kind: "item", item: "فيوجن" });
    });
    it("puts orders of 2 or 3 pieces in multi, 4 or more in big", () => {
        expect(packKey(pack("a", [line("فيوجن"), line("انفوي")])).kind).toBe("multi");
        expect(packKey(pack("b", [line("فيوجن", 2)])).kind).toBe("multi");
        expect(packKey(pack("c", [line("فيوجن"), line("فيوجن")])).kind).toBe("multi");
        expect(packKey(pack("d", [line("فيوجن", 3)])).kind).toBe("multi");
        expect(packKey(pack("e", [line("فيوجن", 2), line("انفوي", 2)])).kind).toBe("big");
    });
    it("separates replacements and refunds", () => {
        expect(packKey(pack("b", [line("فيوجن")], { is_replacement: true })).kind).toBe("replacement");
        expect(packKey(pack("c", [line("فيوجن")], { is_return: true })).kind).toBe("refund");
    });
});

describe("groupForPacking", () => {
    it("orders groups: shared products first, then lone products, multi, replacements, refunds", () => {
        const groups = groupForPacking([
            pack("r", [line("فيوجن")], { is_return: true }),
            pack("m", [line("فيوجن"), line("انفوي")]),
            pack("a1", [line("انفوي")]),
            pack("f1", [line("فيوجن")]),
            pack("p", [line("انفوي")], { is_replacement: true }),
            pack("f2", [line("فيوجن")]),
            pack("f3", [line("فيوجن", 3)]),
        ]);
        expect(groups.map((g) => g.key)).toEqual(["item:فيوجن", "single", "multi", "replacement", "refund"]);
        expect(groups[0].orders.map((o) => o.id)).toEqual(["f1", "f2"]);
        expect(groups[1].orders.map((o) => o.id)).toEqual(["a1"]);
        expect(groups[2].orders.map((o) => o.id)).toEqual(["m", "f3"]);
    });
});

describe("groupForPacking: orders of several pieces", () => {
    it("packs the same set together, whatever order its lines were typed in", () => {
        const groups = groupForPacking([
            pack("x1", [line("فيوجن"), line("انفوي")]),
            pack("solo", [line("فيوجن", 2)]),
            pack("x2", [line("انفوي"), line("فيوجن")]),
            pack("big", [line("بيرسيفيرون", 5)]),
            pack("x3", [line("انفوي"), line("فيوجن")]),
        ]);
        expect(groups.map((g) => g.kind)).toEqual(["bundle", "multi", "big"]);
        expect(groups[0].orders.map((o) => o.id)).toEqual(["x1", "x2", "x3"]);
        expect(groups[0].item).toBe("انفوي + فيوجن");
        expect(groups[1].orders.map((o) => o.id)).toEqual(["solo"]);
        expect(groups[2].orders.map((o) => o.id)).toEqual(["big"]);
    });

    it("tells sets apart by count and size", () => {
        const sized = (name: string, variant: string, quantity = 1) => ({ name, variant_name: variant, quantity, price: 1 }) as OrderItem;
        const groups = groupForPacking([
            pack("a", [sized("قميص", "XL"), sized("قميص", "L")]),
            pack("b", [sized("قميص", "XL"), sized("قميص", "M")]),
            pack("c", [line("فيوجن", 2)]),
            pack("d", [line("فيوجن", 3)]),
        ]);
        expect(groups.map((g) => g.key)).toEqual(["multi"]);
        expect(groups[0].orders.map((o) => o.id)).toEqual(["a", "b", "c", "d"]);
    });

    it("a big set asked twice is a bundle too, and keeps the pieces in its name", () => {
        const groups = groupForPacking([pack("a", [line("فيوجن", 4)]), pack("b", [line("فيوجن", 4)])]);
        expect(groups).toHaveLength(1);
        expect(groups[0]).toMatchObject({ kind: "bundle", item: "فيوجن ×4" });
    });
});

describe("groupForPacking: lines sold by an amount", () => {
    it("one bag is one piece: same product at the same amount groups, another amount packs with the singles", () => {
        const honey = (quantity: number) => ({ name: "عسل", quantity, unit: "kg", unit_step: 0.25, price: 1 }) as OrderItem;
        expect(packKey(pack("a", [honey(6)]))).toEqual({ kind: "item", item: "عسل 1.5 كغم" });
        const groups = groupForPacking([pack("a", [honey(6)]), pack("b", [honey(6)]), pack("c", [honey(4)])]);
        expect(groups.map((g) => g.key)).toEqual(["item:عسل 1.5 كغم", "single"]);
    });
});

describe("deskRows", () => {
    const group = (key: string, orders: number): PackGroup<number> => ({ key, kind: "item", orders: Array.from({ length: orders }, (_, i) => i) });
    const keys = (rows: PackGroup<number>[][]) => rows.map((row) => row.map((g) => g.key));

    it("small groups share a row, a big one has its own", () => {
        expect(keys(deskRows([group("a", 9), group("b", 4), group("c", 3), group("d", 1), group("e", 2)]))).toEqual([["a"], ["b"], ["c", "d", "e"]]);
    });

    it("never moves a group out of its packing order", () => {
        expect(keys(deskRows([group("a", 2), group("b", 6), group("c", 1), group("d", 1)]))).toEqual([["a"], ["b"], ["c", "d"]]);
        expect(deskRows([])).toEqual([]);
    });
});
