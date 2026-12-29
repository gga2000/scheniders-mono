// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StorePageLink } from "./store-page-link";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string) => key, language: "ar" }),
    useTextDir: () => "rtl",
}));

afterEach(cleanup);

describe("StorePageLink", () => {
    it("opens the store editor on the product page, drawn with this product", () => {
        render(<StorePageLink productId="p-1" unsaved={false} />);
        const link = screen.getByRole("link", { name: "productEditor.parts.arrange" });
        expect(link.getAttribute("href")).toBe("/store/edit?page=product&product=p-1");
        expect(link.getAttribute("target")).toBeNull();
    });

    it("opens beside the page while something typed is not saved yet", () => {
        render(<StorePageLink productId="p-1" unsaved />);
        expect(screen.getByRole("link").getAttribute("target")).toBe("_blank");
    });
});
