import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN: "example.com" } }));

import { createPrimeAddressLink } from "./address-request";

type Row = Record<string, unknown>;
const SHOP = "t1";
const NOW = Date.parse("2026-12-25T12:00:00Z");

/** The one row an order may have, with the two writes the server uses on it. */
let row: Row | null;
/** Runs between this caller's read and its write. */
let meanwhile: (() => void) | null;

const db = {
    from: (table: string) => {
        const answer = (data: unknown) => Promise.resolve({ data, error: null });
        if (table !== "order_address_requests") {
            const data = table === "orders" ? { id: "o1" } : table === "tenants" ? { slug: "shop" } : [];
            const chain: Row = { then: (ok: (v: unknown) => unknown) => answer(data).then(ok) };
            for (const m of ["select", "eq", "is", "maybeSingle", "single"]) chain[m] = () => chain;
            return chain;
        }
        const read = { eq: () => read, maybeSingle: () => answer(row && { ...row }), single: () => answer(row && { ...row }) };
        return {
            select: () => read,
            upsert: (values: Row) => ({
                select: () => {
                    meanwhile?.();
                    if (row) return answer([]);
                    row = { address: null, answered_at: null, ...values };
                    return answer([row]);
                },
            }),
            update: (values: Row) => {
                const want: Row = {};
                const chain = {
                    eq: (column: string, value: unknown) => ((want[column] = value), chain),
                    select: () => {
                        meanwhile?.();
                        if (!row || row.token !== want.token) return answer([]);
                        Object.assign(row, values);
                        return answer([row]);
                    },
                };
                return chain;
            },
        };
    },
};
const ask = (now = NOW) => createPrimeAddressLink(db as unknown as Parameters<typeof createPrimeAddressLink>[0], SHOP, "o1", "u1", "app.example.com", now);
const tokenOf = (url: string | null) => url?.split("/address/")[1];

beforeEach(() => {
    row = null;
    meanwhile = null;
});

describe("the link that asks a customer for the address (R3-D4)", () => {
    it("two people asking at once hand out the same working link", async () => {
        meanwhile = () => { row = { token: "the-winner", address: null, answered_at: null }; };
        expect(tokenOf(await ask())).toBe("the-winner");
    });

    it("asking again keeps the address already sent, under one new link", async () => {
        const first = tokenOf(await ask());
        Object.assign(row!, { address: "بابل، الحلة", answered_at: "2026-12-25T13:00:00Z" });
        const second = tokenOf(await ask(NOW + 2 * 3_600_000));
        expect(second).not.toBe(first);
        expect(row).toMatchObject({ address: "بابل، الحلة", token: second });
        // The customer has not answered the second one yet: it is reused.
        expect(tokenOf(await ask(NOW + 3 * 3_600_000))).toBe(second);
    });
});
