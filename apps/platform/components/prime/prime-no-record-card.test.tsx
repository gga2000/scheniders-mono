// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const H = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock("@/hooks/use-prime-no-record", () => ({ usePrimeNoRecord: () => ({ data: H.data }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: { count: number }) => (v ? `${k}:${v.count}` : k) }),
    useTextDir: () => "rtl",
}));

import { PrimeNoRecordCard } from "./prime-no-record-card";

beforeEach(() => {
    H.data = undefined;
});

describe("PrimeNoRecordCard", () => {
    it("lists the orders with a link to each and counts the rest", () => {
        H.data = { count: 7, orders: [{ id: "o1", order_id: "1261204006", customer_name: "زينب", city: "بغداد" }] };
        render(<PrimeNoRecordCard />);
        expect(screen.getByRole("link").getAttribute("href")).toBe("/orders?order=o1");
        expect(screen.getByText("1261204006")).toBeTruthy();
        expect(screen.getByText("prime.noRecord.more:6")).toBeTruthy();
    });

    it("stays away when every order on the road has its parcel", () => {
        H.data = { count: 0, orders: [] };
        const { container } = render(<PrimeNoRecordCard />);
        expect(container.innerHTML).toBe("");
    });
});
