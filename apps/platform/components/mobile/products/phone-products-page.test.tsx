import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Product } from "@/types/product";

/** The phone's Products tab: what a row opens, who may fix a count, and what stands there without products. */

const H = vi.hoisted(() => ({
    crud: {} as Record<string, unknown>,
    may: true,
    role: "admin" as string | null,
    query: "",
    pushed: [] as string[],
}));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(H.query), useRouter: () => ({ push: (href: string) => H.pushed.push(href) }) }));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a> }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ user: null, tenantId: null }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, unknown>) => (vars ? `${key} ${Object.values(vars).join("/")}` : key), language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => H.may, role: H.role }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => H.crud }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" } }));
vi.mock("@/components/products/product-thumb", () => ({
    // eslint-disable-next-line @next/next/no-img-element -- stands in for next/image, whose error event it needs
    ProductThumb: ({ src, onError }: { src: string; onError?: () => void }) => <img data-testid="photo" alt="" src={src} onError={onError} />,
}));
vi.mock("./phone-stock-sheet", () => ({ PhoneStockSheet: ({ product }: { product: Product | null }) => product && <p>fix {product.name}</p> }));
// Rows are drawn as the window scrolls; here every row stands.
vi.mock("@tanstack/react-virtual", () => ({
    useWindowVirtualizer: ({ count, getItemKey }: { count: number; getItemKey: (index: number) => string }) => ({
        getTotalSize: () => count * 84,
        getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ key: getItemKey(index), index, start: index * 84 })),
        measureElement: () => {},
    }),
}));

import { PhoneProductsPage } from "./phone-products-page";

Element.prototype.scrollTo = vi.fn();

const product = (id: string, over: Partial<Product> = {}) =>
    ({ id, name: id, sku: null, price: 25_000, stock_quantity: 50, reserved_quantity: 0, low_stock_threshold: 5, image_url: null, is_visible: true, is_archived: false, is_supply: false, is_filler: false, ...over }) as unknown as Product;

const refetch = vi.fn();
const show = (products: Product[], over: Record<string, unknown> = {}) => {
    H.crud = { products, pending: false, error: null, refetch, ...over };
    render(<QueryClientProvider client={new QueryClient()}><PhoneProductsPage /></QueryClientProvider>);
};
const rows = () => screen.getAllByRole("listitem");
const names = () => screen.getAllByRole("link").map((link) => link.getAttribute("href")).filter((href) => /^\/products\/(?!new|photos)/.test(href ?? ""));
const state = () => document.querySelector("[data-empty-state]")?.getAttribute("data-empty-state");

beforeEach(() => {
    Object.assign(H, { may: true, role: "admin", query: "", pushed: [] });
    refetch.mockClear();
});
afterEach(cleanup);

describe("a product's row", () => {
    it("opens the product, and its count on its own", () => {
        show([product("perfume")]);
        expect(names()).toEqual(["/products/perfume/edit"]);
        fireEvent.click(screen.getByRole("button", { name: "phone.products.stockOf perfume/50" }));
        expect(screen.getByText("fix perfume")).toBeTruthy();
    });

    it("has no count to press where it is kept elsewhere, or for someone who may not change it", () => {
        show([product("shirt", { stock_by_size: true }), product("dates", { sell_unit: "kg", unit_step: 1 })]);
        expect(rows().flatMap((row) => [...row.querySelectorAll("button")])).toEqual([]);
        // The whole row opens the product then, its count included.
        expect(rows()[0].querySelector("a")?.textContent).toContain("50");
        cleanup();
        H.may = false;
        show([product("perfume")]);
        expect(rows().flatMap((row) => [...row.querySelectorAll("button")])).toEqual([]);
        expect(document.querySelector("a[href='/products/new']")).toBeNull();
        expect(document.querySelector("a[href='/products/photos']")).toBeNull();
    });
});

describe("a product's photo", () => {
    it("gives way to a box when it cannot be had", () => {
        show([product("a", { image_url: "https://x.test/a.jpg" }), product("b")]);
        expect(screen.getAllByTestId("photo")).toHaveLength(1);
        fireEvent.error(screen.getByTestId("photo"));
        expect(screen.queryByTestId("photo")).toBeNull();
        expect(document.querySelectorAll("li .lucide-package")).toHaveLength(2);
    });
});

describe("the list", () => {
    const SHOP = [product("perfume"), product("empty", { stock_quantity: 0 }), product("spare", { is_filler: true })];

    it("keeps extra products behind their own row", () => {
        show(SHOP);
        expect(names()).toEqual(["/products/perfume/edit", "/products/empty/edit"]);
        const open = screen.getByRole("button", { name: /products.filler.group/ });
        expect(open.getAttribute("aria-expanded")).toBe("false");
        fireEvent.click(open);
        expect(names()).toEqual(["/products/perfume/edit", "/products/empty/edit", "/products/spare/edit"]);
    });

    it("is narrowed by the pills and the search, and one tap shows everything again", () => {
        show([SHOP[0], SHOP[1]]);
        fireEvent.click(document.querySelector("[data-chip=out_of_stock]") as Element);
        expect(names()).toEqual(["/products/empty/edit"]);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "perfume" } });
        expect(state()).toBe("noResults");
        fireEvent.click(screen.getByRole("button", { name: "phone.orders.dropAll" }));
        expect(names()).toEqual(["/products/perfume/edit", "/products/empty/edit"]);
    });

    it("opens on the product a link searches for", () => {
        H.query = "search=perfume";
        show(SHOP);
        expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("perfume");
        expect(names()).toEqual(["/products/perfume/edit"]);
    });
});

describe("without products", () => {
    it("waits on grey rows, and never says there are none before it knows", () => {
        show([], { pending: true });
        expect(screen.getByTestId("phone-products-loading").getAttribute("aria-busy")).toBe("true");
        // Drawn in the outline too, but hidden until the first text says so.
        expect(document.querySelector("[data-empty-state]")?.closest(".hidden")).toBeTruthy();
    });

    it("offers a new shop its first product, to whoever may add one", () => {
        show([]);
        expect(state()).toBe("noProducts");
        fireEvent.click(screen.getByRole("button", { name: "products.firstRun.cta" }));
        expect(H.pushed).toEqual(["/products/new"]);
        cleanup();
        H.may = false;
        show([]);
        expect(screen.queryByRole("button", { name: "products.firstRun.cta" })).toBeNull();
    });

    it("says when they did not load, and reads them again", () => {
        show([], { error: "Failed to fetch" });
        expect(state()).toBe("failed");
        fireEvent.click(screen.getByRole("button", { name: "phone.home.retry" }));
        expect(refetch).toHaveBeenCalled();
    });
});
