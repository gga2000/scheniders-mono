import { describe, expect, it } from "vitest";
import { FULL_PRODUCTS_HREF, opensFullProducts } from "./full-page";

const query = (href: string) => new URL(href, "https://app.example").searchParams;

describe("the computer's products page on a phone", () => {
    it("opens for a link to one of its tabs, views or filters, and for the button that asks for it", () => {
        for (const href of [FULL_PRODUCTS_HREF, "/products?tab=stock", "/products?view=kanban", "/products?filter=low_stock"]) expect(opensFullProducts(query(href)), href).toBe(true);
    });

    it("leaves the phone its short list, also for a search", () => {
        for (const href of ["/products", "/products?search=envoy"]) expect(opensFullProducts(query(href)), href).toBe(false);
    });
});
