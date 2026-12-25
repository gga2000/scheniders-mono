import { describe, expect, it } from "vitest";
import { COLUMN_KEYS, DEFAULT_COLUMN_WIDTHS, gridTemplateOf } from "./table-layout";

const tracks = (widths: Record<string, number>) => Object.fromEntries(gridTemplateOf(widths).split(/ (?![^(]*\))/).map((track, i) => [COLUMN_KEYS[i], track]));

describe("the orders table's columns", () => {
    it("shares a wide screen's spare room between the address and the products, so the status ends at the right edge", () => {
        const columns = tracks(DEFAULT_COLUMN_WIDTHS);
        expect(columns.address).toBe("minmax(170px, 170fr)");
        expect(columns.products).toBe("minmax(190px, 190fr)");
        expect(Object.values(columns).filter((track) => track.includes("fr"))).toHaveLength(2);
        expect(COLUMN_KEYS.at(-1)).toBe("status");
    });

    it("keeps the widths a merchant dragged, and the default for a column saved before it existed", () => {
        const { status: _status, ...older } = DEFAULT_COLUMN_WIDTHS;
        const columns = tracks({ ...older, customer: 230, address: 300 });
        expect(columns.customer).toBe("230px");
        expect(columns.address).toBe("minmax(300px, 300fr)");
        expect(columns.status).toBe("140px");
    });
});
