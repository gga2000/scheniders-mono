// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: null as { id: string } | null, tenantId: null as string | null }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => auth }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a> }));

import { CustomersLoading } from "@/components/customers/customers-loading";
import { HomeOutline } from "@/components/mobile/dashboard/home-outline";
import { OrdersOutline } from "@/components/mobile/orders/orders-outline";
import { ProductsOutline } from "@/components/mobile/products/products-outline";
import { ProductsPageSkeleton } from "@/components/products/products-page-skeleton";
import { HomeLoading } from "@/components/dashboard/home-loading";
import { useOpening } from "@/hooks/use-first-text";
import { PAINT_FIRST_GLOBAL, type FirstPhone } from "@/lib/boot/first-text";
import { BOOT_SCRIPT } from "@/lib/boot/script";
import { adIconId, markIconId, statusIconId } from "@/lib/orders/order-icon-ids";
import { OPEN_ORDER_PLACE, type PhoneMarkId } from "@/lib/orders/phone-marks";
import { ALL_ORDER_STATUSES } from "@/lib/schemas";

/** Every icon the server can name on a phone's order card (lib/orders/order-icon-ids.ts). */
const PHONE_ICONS = [
    ...ALL_ORDER_STATUSES.map((status) => statusIconId(status, false)),
    statusIconId("new", true),
    ...(Object.keys(OPEN_ORDER_PLACE) as PhoneMarkId[]).map(markIconId),
    ...["facebook", "instagram", "tiktok", "google"].map(adIconId),
];

const HOME = { path: "/dashboard", page: <HomeLoading />, field: "value", first: [{ looks: { "": ["none", "none"] }, title: "", note: "" }, { label: "زوار المتجر", period: "اليوم", value: "1,240" }, { label: "طلبات", period: "اليوم", value: "31" }] };
const CUSTOMERS = { path: "/customers", page: <CustomersLoading />, field: "phone", first: [{ name: "زينب", phone: "0770 000 0001" }] };
const SHELF = [
    { look: "alert filler", total: "43", sold: "3,566", critical: "7 نفد مخزونها", warning: "2 مخزونها منخفض", info: "", filler: "منتجات إضافية (26)" },
    { look: "low", name: "عطر ورد", price: "36,750 د.ع", category: "عطور", stock: "مخزون منخفض (5)", photo: "/a.webp 256w" },
    { look: "in", name: "عطر عود", price: "44,750 د.ع", category: "عطور", stock: "متوفر (12)", photo: "" },
];
const PRODUCTS = { path: "/products", page: <ProductsPageSkeleton />, field: "name", first: SHELF };

/** Run the head script on `path` with the first load answering `first`, as the order list's own answer does too; resolves once the answer is in. */
async function open(path: string, first: unknown) {
    const whose = { userId: "u-1", tenantId: "t-1" };
    const fetch = () => Promise.resolve(new Response(JSON.stringify({ session: whose, ...whose, first })));
    new Function("location", "fetch", BOOT_SCRIPT)(new URL(`https://app.example${path}`), fetch);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}
// jsdom has no scrolling; the phone's pills bring the lit one into view.
Element.prototype.scrollTo = () => undefined;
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

/** A phone's pages: entries by name, each with a look, and lines that go into a photo, a link or an icon as well as into text. */
const PHONE: { path: string; page: React.ReactElement; first: FirstPhone; field: string; values: string[] }[] = [
    {
        path: "/dashboard",
        page: <HomeOutline />,
        first: {
            needs: { look: "work", waiting: "5" },
            "need-0": { count: "3", label: "طلبات جديدة تنتظر اتصال", action: "ابدأ", href: "/orders" },
            "need-1": { count: "2", label: "مؤكدة وجاهزة للشحن", action: "افتح", href: "/orders?status=confirmed" },
            today: { orders: "7", yesterday: "البارحة: 4" },
            week: { look: "none" },
        },
        field: "label",
        values: ["طلبات جديدة تنتظر اتصال", "مؤكدة وجاهزة للشحن"],
    },
    {
        path: "/orders",
        page: <OrdersOutline onAllDays={() => undefined} />,
        first: {
            list: { look: "rows" },
            "row-0": { look: "heading", day: "اليوم", count: "طلبين" },
            "row-1": { look: "order marks", name: "زينب", tel: "tel:07700000001", photo: "/a.webp 1x", mark0: "مستعجل", mark0Colour: "text-red-700", mark0Icon: "#icon-mark-urgent" },
            "row-2": { look: "order lost nophone", name: "علي", tel: "" },
        },
        field: "name",
        values: ["زينب", "علي"],
    },
    {
        path: "/products",
        page: <ProductsOutline />,
        first: {
            shelf: { look: "edit" },
            list: { look: "rows" },
            "tab-all": { look: "on", count: "2" },
            "product-0": { look: "", name: "عطر ورد", href: "/products/p-1", photo: "/a.webp 64w", stock: "4", stockLabel: "قليل", stockColour: "bg-amber-100 text-amber-800" },
            "product-1": { look: "hidden", name: "عطر عود", href: "/products/p-2", stock: "50", stockLabel: "متوفر" },
        },
        field: "name",
        values: ["عطر ورد", "عطر عود"],
    },
];

describe.each(PHONE)("a phone's first text on $path", ({ path, page, first, field, values }) => {
    beforeEach(() => width(390));
    const row = (name: string) => document.querySelector(`[data-row="${name}"]`);

    it("is written into the outlines by name, and stays when React takes the page over", async () => {
        const box = document.createElement("div");
        document.body.append(box);
        box.innerHTML = renderToString(page);
        await open(path, first);
        expect(lines(field)).toEqual(values);
        for (const [name, entry] of Object.entries(first)) expect(row(name)?.getAttribute("data-filled"), name).toBe(entry.look ?? "");
        expect(filled()).toBe(Object.keys(first).length);
        const complained = vi.spyOn(console, "error").mockImplementation(() => undefined);
        let root: Root | undefined;
        await act(async () => { root = hydrateRoot(box, page); });
        expect(lines(field)).toEqual(values);
        expect(complained).not.toHaveBeenCalled();
        await act(async () => root?.unmount());
    });

    it("is left out in English and in a window wide enough for the computer's page", async () => {
        document.body.innerHTML = renderToString(page);
        localStorage.setItem("schneiders_language", "en");
        await open(path, first);
        localStorage.clear();
        width(768);
        await open(path, first);
        expect(filled()).toBe(0);
    });

    it("is left out for a link that asks for something else", async () => {
        document.body.innerHTML = renderToString(page);
        await open(`${path}?status=new`, first);
        expect(filled()).toBe(0);
    });
});

describe("what a phone's first text fills besides words", () => {
    beforeEach(() => width(390));
    const show = async ({ path, page, first }: (typeof PHONE)[number]) => {
        document.body.innerHTML = renderToString(page);
        await open(path, first);
    };
    const attribute = (row: string, line: string, name: string) => document.querySelector(`[data-row="${row}"] [data-line="${line}"]`)?.getAttribute(name) ?? null;

    it("is where a line of work leads, before the page is awake", async () => {
        await show(PHONE[0]);
        expect(attribute("need-1", "href", "href")).toBe("/orders?status=confirmed");
        expect(attribute("need-2", "href", "href")).toBeNull();
    });

    it("is an order's photo, its number to call, and each mark's icon and colours", async () => {
        await show(PHONE[1]);
        expect(attribute("row-1", "photo", "srcset")).toBe("/a.webp 1x");
        expect(attribute("row-1", "tel", "href")).toBe("tel:07700000001");
        expect(attribute("row-1", "mark0Icon", "href")).toBe("#icon-mark-urgent");
        expect(document.querySelector('[data-row="row-1"] [data-colour="mark0Colour"]')?.className).toContain("text-red-700");
        // Another shop's page: everything goes with the text.
        act(() => window[PAINT_FIRST_GLOBAL]?.("u-1", "t-2"));
        expect(attribute("row-1", "photo", "srcset")).toBeNull();
        expect(attribute("row-1", "tel", "href")).toBeNull();
        expect(document.querySelector('[data-row="row-1"] [data-colour="mark0Colour"]')?.className).not.toContain("text-red-700");
    });

    it("has a picture for every icon it can name", async () => {
        await show(PHONE[1]);
        const icons = new Set([...document.querySelectorAll("symbol")].map((symbol) => `#${symbol.id}`));
        expect(icons.has("#icon-mark-urgent")).toBe(true);
        expect(PHONE_ICONS.filter((id) => !icons.has(`#${id}`))).toEqual([]);
    });

    it("is left out while this device keeps a Prime queue open, which is another list", async () => {
        localStorage.setItem("orders-ui-store", JSON.stringify({ state: { primeQueue: "fix" } }));
        await show(PHONE[1]);
        expect(filled()).toBe(0);
    });
});

describe("a phone page while it opens", () => {
    const Page = ({ loading }: { loading: boolean }) => <p>{useOpening(loading) ? "opening" : "open"}</p>;

    it("opens once: what loads later is not an opening, and takes no first text", async () => {
        window[PAINT_FIRST_GLOBAL] = vi.fn();
        const { rerender, container } = render(<Page loading />);
        expect(container.textContent).toBe("opening");
        expect(window[PAINT_FIRST_GLOBAL]).toBeDefined();
        rerender(<Page loading={false} />);
        expect(container.textContent).toBe("open");
        expect(window[PAINT_FIRST_GLOBAL]).toBeUndefined();
        rerender(<Page loading />);
        expect(container.textContent).toBe("open");
    });
});
