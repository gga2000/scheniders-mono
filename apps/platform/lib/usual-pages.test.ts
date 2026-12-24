// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { noteOpened, worthFetchingAhead } from "./usual-pages";

const isUsualPage = (href: string) => worthFetchingAhead(href, "/elsewhere");

beforeEach(() => localStorage.clear());

describe("usual pages", () => {
    it("keeps the last five pages opened, each once", () => {
        for (const page of ["/team", "/orders", "/printing", "/orders", "/customers", "/products", "/prime"]) noteOpened(page);
        expect(["/orders", "/printing", "/customers", "/products", "/prime"].every(isUsualPage)).toBe(true);
        expect(isUsualPage("/team")).toBe(false);
    });

    it("knows a page by its path, whatever the query", () => {
        noteOpened("/settings");
        expect(isUsualPage("/settings?section=vault")).toBe(true);
    });

    it("never stores one customer's or order's address", () => {
        noteOpened("/customers/07701234567");
        expect(localStorage.length).toBe(0);
    });

    it("leaves out the page already open", () => {
        noteOpened("/orders");
        expect(worthFetchingAhead("/orders", "/orders")).toBe(false);
    });

    it("knows nothing on a new device or with broken storage", () => {
        expect(isUsualPage("/orders")).toBe(false);
        localStorage.setItem("usualPages", "{oops");
        expect(isUsualPage("/orders")).toBe(false);
    });
});
