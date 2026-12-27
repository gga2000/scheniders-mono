// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: null as { id: string } | null, tenantId: null as string | null }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => auth }));

import { BOOT_ORDERS_MAX_AGE_MS } from "@/lib/boot/orders";
import { PAINT_FIRST_GLOBAL } from "@/lib/boot/first-text";
import type { FirstRow } from "@/lib/boot/first-rows";
import { BOOT_SCRIPT } from "@/lib/boot/script";
import { useDropFirstText } from "@/hooks/use-first-text";
import { OrderRowsSkeleton } from "./order-rows-skeleton";
import { OrdersPageSkeleton } from "./orders-page-skeleton";

const row = (name: string): FirstRow => ({ name, id: "#1", date: "24/12", time: "02:56 م", age: "قبل 4 د", products: "عطر ×1", phone: "0770 000 0001", place: "بغداد", total: "34,750" });
const ANSWER = { userId: "u-1", tenantId: "t-1", first: [row("زينب"), row("<b>حيدر</b>")] };

/** Run the head script on /orders with the list answering `body`; resolves once the answer is in. */
async function open(body: unknown = ANSWER) {
    const fetch = (url: string) => Promise.resolve(new Response(JSON.stringify(url.startsWith("/api/boot/orders") ? body : {})));
    new Function("location", "fetch", BOOT_SCRIPT)(new URL("https://app.example/orders"), fetch);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}
const lines = (field: keyof FirstRow) => [...document.querySelectorAll(`[data-line=${field}]`)].map((el) => el.textContent);
const filled = () => document.querySelectorAll("[data-first][data-filled]").length;

beforeEach(() => {
    localStorage.clear();
    auth.user = null;
    auth.tenantId = null;
});
afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
    delete window[PAINT_FIRST_GLOBAL];
    vi.restoreAllMocks();
});

describe("the first orders in the loading outlines", () => {
    it("are written as text once read, the other outlines staying grey", async () => {
        document.body.innerHTML = renderToString(<OrdersPageSkeleton />);
        expect(lines("name")).toEqual(["", "", "", ""]);
        await open();
        expect(lines("name")).toEqual(["زينب", "<b>حيدر</b>", "", ""]);
        expect(lines("total")).toEqual(["34,750", "34,750", "", ""]);
        expect(document.querySelector("[data-line] b")).toBeNull();
        expect(filled()).toBe(2);
    });

    it("stay when React takes the page over, with no mismatch reported", async () => {
        const box = document.createElement("div");
        document.body.append(box);
        box.innerHTML = renderToString(<OrdersPageSkeleton />);
        await open();
        const complained = vi.spyOn(console, "error").mockImplementation(() => undefined);
        let root: Root | undefined;
        await act(async () => { root = hydrateRoot(box, <OrdersPageSkeleton />); });
        expect(lines("name").slice(0, 2)).toEqual(["زينب", "<b>حيدر</b>"]);
        expect(complained).not.toHaveBeenCalled();
        await act(async () => root?.unmount());
    });

    it("are there when React draws the outlines anew", async () => {
        await open();
        render(<OrdersPageSkeleton />);
        expect(filled()).toBe(2);
    });

    it("are taken out when the page belongs to another user or shop", async () => {
        await open();
        const view = render(<OrdersPageSkeleton />);
        auth.user = { id: "u-1" };
        auth.tenantId = "t-1";
        view.rerender(<OrdersPageSkeleton />);
        expect(filled()).toBe(2);
        auth.tenantId = "t-2";
        view.rerender(<OrdersPageSkeleton />);
        expect(filled()).toBe(0);
        expect(lines("name")).toEqual(["", "", "", ""]);
    });

    it("are not drawn from an old answer", async () => {
        await open();
        const later = Date.now() + BOOT_ORDERS_MAX_AGE_MS + 1;
        vi.spyOn(Date, "now").mockReturnValue(later);
        render(<OrdersPageSkeleton />);
        expect(filled()).toBe(0);
    });

    it("are gone once the list has been on screen, even when the answer comes after it", async () => {
        function List() {
            useDropFirstText(true);
            return null;
        }
        await open();
        const list = render(<List />);
        list.rerender(<OrdersPageSkeleton />);
        expect(filled()).toBe(0);
    });

    it("leave an outline with no order the grey outline it always was", () => {
        const opening = render(<OrderRowsSkeleton variant="cards" firstOrders />).container;
        const plain = render(<OrderRowsSkeleton variant="cards" />).container;
        const grey = opening.querySelector("[data-first] > .contents");
        expect(grey).not.toBeNull();
        expect(grey?.innerHTML).toBe(plain.querySelector("[aria-busy] > div")?.innerHTML);
        expect(grey?.querySelector("[data-line]")).toBeNull();
    });

    it("never touch the outlines of a list that is not the opening one", async () => {
        await open();
        render(<OrderRowsSkeleton variant="cards" />);
        expect(document.querySelectorAll("[data-first], [data-line]")).toHaveLength(0);
    });

    it("are left out where the page shows something else", async () => {
        const looks: [string, string][] = [
            ["schneiders_language", "en"],
            ...[{ viewMode: "table" }, { viewMode: "kanban" }, { compactView: 1 }, { primeQueue: "back" }].map((state): [string, string] => ["orders-ui-store", JSON.stringify({ state })]),
        ];
        for (const [key, value] of looks) {
            localStorage.clear();
            localStorage.setItem(key, value);
            await open();
            expect(window[PAINT_FIRST_GLOBAL], `${key} ${value}`).toBeUndefined();
        }
        localStorage.setItem("orders-ui-store", JSON.stringify({ state: { viewMode: "list", compactView: 0, primeQueue: null } }));
        await open();
        expect(window[PAINT_FIRST_GLOBAL]).toBeDefined();
    });

    it("are left out on a phone, where the list is another page", async () => {
        document.body.innerHTML = renderToString(<OrdersPageSkeleton />);
        const width = window.innerWidth;
        window.innerWidth = 390;
        await open();
        window.innerWidth = width;
        expect(filled()).toBe(0);
    });
});
