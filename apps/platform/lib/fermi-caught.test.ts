import { describe, expect, it } from "vitest";
import { caughtLines, caughtSince, type CaughtRow } from "./fermi-caught";

const row = (kind: CaughtRow["kind"], id: string, total: number): CaughtRow => ({
    kind, id, total, order_id: `DLV-${id}`, customer_name: "زينب", at: "2026-12-24T09:00:00Z",
});

describe("what Fermi caught", () => {
    it("says each kind once with its whole count, and leaves out what did not happen", () => {
        const lines = caughtLines([row("confirmed", "1", 12), row("confirmed", "2", 12), row("repeat", "3", 1)]);
        expect(lines.map((line) => [line.kind, line.total, line.orders.length])).toEqual([["repeat", 1, 1], ["confirmed", 12, 2]]);
        expect(caughtLines([])).toEqual([]);
    });

    it("looks back over seven Baghdad days, today included", () => {
        // 00:30 on 25 Dec in Baghdad: the week starts at midnight of the 19th there.
        expect(caughtSince(Date.parse("2026-12-24T21:30:00Z"))).toBe("2026-12-18T21:00:00.000Z");
    });
});
