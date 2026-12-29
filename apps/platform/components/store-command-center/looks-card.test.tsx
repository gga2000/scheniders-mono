import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@/hooks/use-tenant", () => ({ useBusinessTypes: () => ["perfume"] }));

import { looksFor, WALL_LOOKS } from "@/lib/look-shops/wall-looks";
import { LooksCard } from "./looks-card";

afterEach(cleanup);

const pictures = () => [...document.querySelectorAll("img")].map((img) => img.getAttribute("src"));

describe("the way to the wall of looks, on the Store page", () => {
    it("shows real pictures of looks for the shop's trade, and not of the one it has", () => {
        const [first, second] = looksFor(["perfume"]);
        render(<LooksCard lookId={first.id} locale="en" />);
        expect(screen.getByRole("link").getAttribute("href")).toBe("/store/looks");
        expect(pictures()).toHaveLength(4);
        expect(pictures()[0]).toBe(second.picture);
        expect(pictures()).not.toContain(first.picture);
    });

    it("says how many looks there are", () => {
        render(<LooksCard lookId={null} locale="ar" />);
        expect(screen.getByRole("link").textContent).toContain(String(WALL_LOOKS.length));
    });
});
