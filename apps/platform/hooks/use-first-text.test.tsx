// @vitest-environment jsdom
import { act, cleanup } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: null as { id: string } | null, tenantId: null as string | null }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => auth }));

import { CustomersLoading } from "@/components/customers/customers-loading";
import { HomeLoading } from "@/components/dashboard/home-loading";
import { PAINT_FIRST_GLOBAL } from "@/lib/boot/first-text";
import { BOOT_SCRIPT } from "@/lib/boot/script";

const HOME = { path: "/dashboard", page: <HomeLoading />, field: "value", first: [{ looks: { "": ["none", "none"] }, title: "", note: "" }, { label: "زوار المتجر", period: "اليوم", value: "1,240" }, { label: "طلبات", period: "اليوم", value: "31" }] };
const CUSTOMERS = { path: "/customers", page: <CustomersLoading />, field: "phone", first: [{ name: "زينب", phone: "0770 000 0001" }] };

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

describe.each([HOME, CUSTOMERS])("the first text on $path", ({ path, page, field, first }) => {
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
