// @vitest-environment jsdom
import { act, cleanup } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: null as { id: string } | null, tenantId: null as string | null }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => auth }));

import { CustomersLoading } from "@/components/customers/customers-loading";
import { ProductsPageSkeleton } from "@/components/products/products-page-skeleton";
import { HomeLoading } from "@/components/dashboard/home-loading";
import { PAINT_FIRST_GLOBAL } from "@/lib/boot/first-text";
import { BOOT_SCRIPT } from "@/lib/boot/script";

const HOME = { path: "/dashboard", page: <HomeLoading />, field: "value", first: [{ looks: { "": ["none", "none"] }, title: "", note: "" }, { label: "زوار المتجر", period: "اليوم", value: "1,240" }, { label: "طلبات", period: "اليوم", value: "31" }] };
const CUSTOMERS = { path: "/customers", page: <CustomersLoading />, field: "phone", first: [{ name: "زينب", phone: "0770 000 0001" }] };
const SHELF = [
    { look: "alert filler", total: "43", sold: "3,566", critical: "7 نفد مخزونها", warning: "2 مخزونها منخفض", info: "", filler: "منتجات إضافية (26)" },
    { look: "low", name: "عطر ورد", price: "36,750 د.ع", category: "عطور", stock: "مخزون منخفض (5)", photo: "/a.webp 256w" },
    { look: "in", name: "عطر عود", price: "44,750 د.ع", category: "عطور", stock: "متوفر (12)", photo: "" },
];
const PRODUCTS = { path: "/products", page: <ProductsPageSkeleton />, field: "name", first: SHELF };

/** Run the head script on `path` with the first load answering `first`; resolves once the answer is in. */
async function open(path: string, first: unknown) {
    const fetch = () => Promise.resolve(new Response(JSON.stringify({ session: { userId: "u-1", tenantId: "t-1" }, first })));
    new Function("location", "fetch", BOOT_SCRIPT)(new URL(`https://app.example${path}`), fetch);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}
const lines = (field: string) => [...document.querySelectorAll(`[data-line=${field}]`)].map((el) => el.textContent).filter(Boolean);
const filled = () => document.querySelectorAll("[data-first][data-filled]").length;
const width = (px: number) => Object.defineProperty(window, "innerWidth", { value: px, configurable: true, writable: true });

beforeEach(() => {
    localStorage.clear();
    width(1440);
    auth.user = null;
    auth.tenantId = null;
});
afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
    delete window[PAINT_FIRST_GLOBAL];
    vi.restoreAllMocks();
});

describe.each([HOME, CUSTOMERS, PRODUCTS])("the first text on $path", ({ path, page, field, first }) => {
    const values = first.map((row) => (row as Record<string, string>)[field]).filter(Boolean);

    it("is written into the outlines and stays when React takes the page over", async () => {
        const box = document.createElement("div");
        document.body.append(box);
        box.innerHTML = renderToString(page);
        await open(path, first);
        expect(lines(field)).toEqual(values);
        expect(filled()).toBe(first.length);
        const complained = vi.spyOn(console, "error").mockImplementation(() => undefined);
        let root: Root | undefined;
        await act(async () => { root = hydrateRoot(box, page); });
        expect(lines(field)).toEqual(values);
        expect(complained).not.toHaveBeenCalled();
        // The page learns it belongs to another shop: the text goes.
        auth.user = { id: "u-1" };
        auth.tenantId = "t-2";
        await act(async () => { root?.render(<div key="again">{page}</div>); });
        expect(lines(field)).toEqual([]);
        expect(filled()).toBe(0);
        await act(async () => root?.unmount());
    });

    it("lands in both sets of outlines while the page is still arriving, so dropping one leaves the other filled", async () => {
        document.body.innerHTML = `<div id="fallback">${renderToString(page)}</div><div>${renderToString(page)}</div>`;
        await open(path, first);
        expect(filled()).toBe(first.length * 2);
        document.getElementById("fallback")?.remove();
        expect(lines(field)).toEqual(values);
    });

    it("is left out in English and on a phone", async () => {
        document.body.innerHTML = renderToString(page);
        localStorage.setItem("schneiders_language", "en");
        await open(path, first);
        localStorage.clear();
        width(600);
        await open(path, first);
        expect(filled()).toBe(0);
    });

    it("never lands in another page's outlines", async () => {
        document.body.innerHTML = renderToString(path === HOME.path ? CUSTOMERS.page : HOME.page);
        await open(path, first);
        expect(filled()).toBe(0);
    });
});

describe("the first customers", () => {
    it.each([
        ["another view", () => localStorage.setItem("customers-ui-store", JSON.stringify({ state: { viewMode: "list" }, version: 1 })), "/customers"],
        ["no room beside the open menu", () => { width(1300); localStorage.setItem("sidebarCollapsed", "false"); }, "/customers"],
        ["a link with filters", () => undefined, "/customers?risk=high"],
    ])("are left out for %s", async (_why, arrange, path) => {
        document.body.innerHTML = renderToString(CUSTOMERS.page);
        arrange();
        await open(path, CUSTOMERS.first);
        expect(filled()).toBe(0);
    });
});

describe("Home's goal box", () => {
    const ask = { looks: { "": ["ask", "none"], month: ["month", "month"] }, title: "شكد هدفك باليوم؟", note: "", pick0: "5", name0: "عادي" };
    const look = () => document.querySelector("[data-first=home]")?.getAttribute("data-filled");

    it("takes the look the server names", async () => {
        document.body.innerHTML = renderToString(HOME.page);
        await open(HOME.path, [ask]);
        expect(look()).toBe("ask");
        expect(lines("pick0")).toEqual(["5"]);
    });

    it("stays away once this shop's question was closed on this device", async () => {
        document.body.innerHTML = renderToString(HOME.page);
        localStorage.setItem("fermiGoalAskClosed", "t-9,t-1");
        await open(HOME.path, [ask]);
        expect(look()).toBe("none");
    });

    it("is the month's where this device picked the month", async () => {
        document.body.innerHTML = renderToString(HOME.page);
        localStorage.setItem("fermiGoalSpan", "month");
        await open(HOME.path, [ask]);
        expect(look()).toBe("month");
    });

    it("is the usual one where this device keeps something it does not know", async () => {
        document.body.innerHTML = renderToString(HOME.page);
        localStorage.setItem("fermiGoalSpan", "year");
        await open(HOME.path, [ask]);
        expect(look()).toBe("ask");
    });
});

describe("the first products", () => {
    const show = async (kept: Record<string, unknown> = {}, path = "/products") => {
        localStorage.setItem("products-ui-store", JSON.stringify({ state: kept }));
        document.body.innerHTML = renderToString(<ProductsPageSkeleton />);
        await open(path, structuredClone(SHELF));
    };
    const look = () => document.querySelector("[data-first=products]")?.getAttribute("data-filled");
    const photos = () => [...document.querySelectorAll("img[data-line=photo]")].map((img) => img.getAttribute("srcset")).filter((set) => set !== null);

    it("bring their photo, and none where the product has none", async () => {
        await show();
        expect(photos()).toEqual(["/a.webp 256w"]);
        // Another shop's page: the photo goes with the text.
        act(() => window[PAINT_FIRST_GLOBAL]?.("u-1", "t-2"));
        expect(photos()).toEqual([]);
    });

    it("are left out where this browser opens the page on another view, order or tab", async () => {
        const others = [{ viewMode: "list" }, { sortBy: "name" }, { sortReversed: true }, { gridDensity: "comfortable" }, { gridGroupByCategory: true }, { showInsights: true }, { hiddenCardFacts: { "u-1": ["cost"] } }];
        for (const kept of others) {
            await show(kept);
            expect(filled(), JSON.stringify(kept)).toBe(0);
        }
        await show({}, "/products?tab=categories");
        expect(filled()).toBe(0);
        await show({ viewMode: "grid", sortBy: "sales", hiddenCardFacts: { "u-1": [] } });
        expect(filled()).toBe(SHELF.length);
    });

    it("leave out a low-stock warning that was put off, and the strip with it once none is left", async () => {
        const later = Date.now() + 60_000;
        await show({ alertSnooze: { critical: later, warning: Date.now() - 1 } });
        expect(lines("critical")).toEqual([]);
        expect(lines("warning")).toEqual(["2 مخزونها منخفض"]);
        expect(look()).toContain("alert");
        await show({ alertSnooze: { critical: later, warning: later } });
        expect(look()).not.toContain("alert");
        expect(look()).toContain("filler");
    });
});
