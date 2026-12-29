/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import type { Product, ProductVariant } from "@/types/product";

// t() returns the key so assertions can target strings without coupling the
// test to Arabic or English copy. Values it is given follow in brackets:
// t("x.left", { count: 5 }) reads "x.left(5)".
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, vars?: unknown) =>
            vars && typeof vars === "object" ? `${key}(${Object.values(vars).join(",")})` : key,
        language: "ar",
    }),
}));

const products: Product[] = [];
vi.mock("@/hooks/use-products-crud", () => ({
    useProductsCrud: () => ({ products, loading: false }),
}));

// Recent order lines feed the top-seller ordering; tests set them directly.
import type { RecentSaleLine } from "@/lib/product-recent-sales";
let recentLines: RecentSaleLine[] | undefined;
vi.mock("@/hooks/use-recent-order-lines", () => ({
    useRecentOrderLines: () => ({ data: recentLines }),
}));

import { Dialog, DialogContent, DialogTitle } from "@scheniders/ui/dialog";
import { sellableVariants } from "@/lib/orders/order-catalogue";
import { sizesOnSale } from "@/lib/products/size-stock";
import { ProductPicker } from "./product-picker";

function makeProduct(over: Partial<Product> & { id: string; name: string }): Product {
    return {
        created_at: "2026-01-01T00:00:00Z",
        price: 10000,
        stock_quantity: 5,
        reserved_quantity: 0,
        open_box_quantity: 0,
        low_stock_threshold: 1,
        is_archived: false,
        is_supply: false,
        is_filler: false,
        status: "active",
        product_type: "physical",
        ...over,
    } as Product;
}

function setProducts(next: Product[]) {
    products.length = 0;
    products.push(...next);
}

const MAIN = makeProduct({ id: "m1", name: "انفوي بلو" });
const OTHER_MAIN = makeProduct({ id: "m2", name: "ويفر انتنس" });
const FILLER_A = makeProduct({ id: "f1", name: "تمر كراميل", is_filler: true });
const FILLER_B = makeProduct({ id: "f2", name: "عود ساتان", is_filler: true });

function renderPicker(onPick = vi.fn()) {
    return { onPick, ...render(<ProductPicker open onClose={vi.fn()} onPick={onPick} />) };
}

/** A product's name as shown. A search marks the matched word inside the name, so the name is read whole. */
const shownName = (name: string) =>
    screen.queryAllByTestId("picker-name").find((element) => element.textContent === name) ?? null;

/** How many products the list holds, as written in the search box. */
const shownCount = () => screen.getByTestId("picker-count").textContent;

/** The collapsed group header, which also carries the filler count. */
const fillerToggle = () =>
    screen.getByText(/orders\.productPicker\.fillerGroup/).closest("button") as HTMLElement;

afterEach(() => {
    cleanup();
    setProducts([]);
    recentLines = undefined;
});

describe("ProductPicker filler grouping", () => {
    it("lists main stock and hides filler behind a collapsed group", () => {
        setProducts([MAIN, FILLER_A, FILLER_B]);
        renderPicker();

        expect(screen.getByText("انفوي بلو")).toBeDefined();
        expect(screen.queryByText("تمر كراميل")).toBeNull();
        expect(screen.queryByText("عود ساتان")).toBeNull();
    });

    it("names how many filler products are tucked away", () => {
        setProducts([MAIN, FILLER_A, FILLER_B]);
        renderPicker();

        expect(within(fillerToggle()).getByText(/\(2\)/)).toBeDefined();
    });

    it("counts filler in the total even while collapsed", () => {
        setProducts([MAIN, FILLER_A, FILLER_B]);
        renderPicker();

        expect(shownCount()).toBe("orders.productPicker.count(3)");
    });

    it("reveals filler when the group is opened, and hides it again", () => {
        setProducts([MAIN, FILLER_A]);
        renderPicker();

        fireEvent.click(fillerToggle());
        expect(screen.getByText("تمر كراميل")).toBeDefined();

        fireEvent.click(fillerToggle());
        expect(screen.queryByText("تمر كراميل")).toBeNull();
    });

    it("renders no group at all when nothing is filler", () => {
        setProducts([MAIN, OTHER_MAIN]);
        renderPicker();

        expect(screen.queryByText(/orders\.productPicker\.fillerGroup/)).toBeNull();
    });

    // The bug this guards: staff search a real product name, every match is
    // filler, and the picker shows an empty list with the answer hidden one
    // click away.
    it("opens the group automatically when only filler matches the search", () => {
        setProducts([MAIN, FILLER_A]);
        renderPicker();

        fireEvent.change(screen.getByPlaceholderText("orders.productPicker.search"), {
            target: { value: "تمر" },
        });

        expect(shownName("تمر كراميل")).not.toBeNull();
        expect(shownCount()).toBe("orders.productPicker.results(1)");
    });

    it("leaves the group collapsed while main stock still matches the search", () => {
        setProducts([makeProduct({ id: "m3", name: "كراميل مملح" }), FILLER_A]);
        renderPicker();

        fireEvent.change(screen.getByPlaceholderText("orders.productPicker.search"), {
            target: { value: "كراميل" },
        });

        expect(shownName("كراميل مملح")).not.toBeNull();
        expect(shownName("تمر كراميل")).toBeNull();
    });

    it("still shows the empty state when neither main nor filler matches", () => {
        setProducts([MAIN, FILLER_A]);
        renderPicker();

        fireEvent.change(screen.getByPlaceholderText("orders.productPicker.search"), {
            target: { value: "لا يوجد" },
        });

        expect(screen.getByText("orders.productPicker.noProducts")).toBeDefined();
    });

    it("a filler product can still be ordered — it is stock depth, not a block", () => {
        setProducts([MAIN, FILLER_A]);
        const { onPick } = renderPicker();

        fireEvent.click(fillerToggle());
        fireEvent.click(screen.getByText("تمر كراميل"));
        fireEvent.click(screen.getByText(/orders\.productPicker\.add/));

        expect(onPick).toHaveBeenCalledTimes(1);
        expect(onPick.mock.calls[0][0]).toMatchObject([{ product_id: "f1", quantity: 1 }]);
    });

    it("keeps supplies and archived products out of both lists", () => {
        setProducts([
            MAIN,
            makeProduct({ id: "s1", name: "علبة تغليف", is_supply: true, is_filler: true }),
            makeProduct({ id: "a1", name: "منتج مؤرشف", is_archived: true, is_filler: true }),
        ]);
        renderPicker();

        expect(screen.queryByText(/orders\.productPicker\.fillerGroup/)).toBeNull();
        expect(shownCount()).toBe("orders.productPicker.count(1)");
    });
});

describe("ProductPicker top-seller ordering", () => {
    const A = makeProduct({ id: "a", name: "عطر ألف" });
    const B = makeProduct({ id: "b", name: "عطر باء" });
    const C = makeProduct({ id: "c", name: "عطر جيم" });
    // In the order the list shows them.
    const shownNames = () => screen.queryAllByTestId("picker-name").map((element) => element.textContent);

    it("keeps catalogue order until recent sales load", () => {
        setProducts([A, B, C]);
        renderPicker();
        expect(shownNames()).toEqual([A.name, B.name, C.name]);
    });

    it("lists the last 30 days' top sellers first, then the rest", () => {
        setProducts([A, B, C]);
        recentLines = [
            { product_id: "c", quantity: 5 },
            { product_id: "b", quantity: 2 },
            { product_id: "c", quantity: 1 },
        ];
        renderPicker();
        expect(shownNames()).toEqual([C.name, B.name, A.name]);
    });

    it("search still filters the ranked list", () => {
        setProducts([A, B, C]);
        recentLines = [{ product_id: "c", quantity: 5 }];
        renderPicker();
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "باء" } });
        expect(shownNames()).toEqual([B.name]);
    });
});

describe("ProductPicker over another dialog", () => {
    /** The pointer-events value an element really gets: its own, or the nearest ancestor's. */
    const effectivePointerEvents = (el: HTMLElement | null): string => {
        for (let node = el; node; node = node.parentElement) {
            if (node.style.pointerEvents) return node.style.pointerEvents;
        }
        return "auto";
    };

    it("takes clicks when opened over a modal dialog (Replace sheet, order details)", () => {
        setProducts([MAIN]);
        const screenWithPicker = (pickerOpen: boolean) => (
            <>
                <Dialog open>
                    <DialogContent>
                        <DialogTitle>order</DialogTitle>
                    </DialogContent>
                </Dialog>
                <ProductPicker open={pickerOpen} onClose={vi.fn()} onPick={vi.fn()} />
            </>
        );
        // As in the app: the dialog underneath is already open when "add product" opens the picker.
        const { rerender } = render(screenWithPicker(false));
        rerender(screenWithPicker(true));

        expect(document.body.style.pointerEvents).toBe("none");
        const picker = screen.getByRole("dialog", { name: "orders.productPicker.title" });
        expect(effectivePointerEvents(within(picker).getByText("انفوي بلو"))).toBe("auto");
    });
});

describe("ProductPicker stock left", () => {
    it("shows new left after confirmed orders, and open-box left", () => {
        setProducts([makeProduct({ id: "s1", name: "انفوي", stock_quantity: 202, reserved_quantity: 17, open_box_quantity: 5 })]);
        renderPicker();

        expect(screen.getByTestId("picker-stock").textContent).toBe("orders.productPicker.stock.left(185)");
        expect(screen.getByTestId("picker-open-box").textContent).toBe("orders.productPicker.stock.open(5)");
    });

    it("reads an oversold product as how many over, and skips filler", () => {
        setProducts([
            makeProduct({ id: "s2", name: "برسيفيرون", stock_quantity: -84, reserved_quantity: 10 }),
            makeProduct({ id: "s3", name: "مينيا", is_filler: true, stock_quantity: 1, reserved_quantity: 2 }),
        ]);
        renderPicker();

        // Only the main product carries a stock mark: filler is not kept on the shelf.
        expect(screen.getAllByTestId("picker-stock").map((element) => element.textContent)).toEqual(["orders.productPicker.stock.over(94)"]);
    });
});

describe("ProductPicker sizes and colours", () => {
    const variant = (id: string, name: string, over: Partial<ProductVariant> = {}): ProductVariant => ({
        id, product_id: "shirt", created_at: "2026-01-01T00:00:00Z", name,
        stock_quantity: 5, reserved_quantity: 0, is_enabled: true, ...over,
    });
    const SHIRT = makeProduct({
        id: "shirt", name: "قميص قطن", short_name: "قميص", price: 25000, image_url: "https://img/shirt.jpg",
        variants: [
            variant("v-s", "S / أسود", { display_order: 0 }),
            variant("v-m", "M / أسود", { display_order: 1, price: 27000, image_url: "https://img/m.jpg", stock_quantity: 3, reserved_quantity: 1 }),
            variant("v-l", "L / أسود", { display_order: 2, stock_quantity: 0 }),
            variant("v-off", "XL / أسود", { display_order: 3, is_enabled: false }),
        ],
    });

    it("opens the sizes, with what is left of each, and never the switched-off one", () => {
        setProducts([SHIRT]);
        renderPicker();
        fireEvent.click(screen.getByText("قميص قطن"));

        const cells = screen.getAllByTestId("picker-size-cell");
        expect(cells[1].textContent).toContain("M / أسود");
        expect(cells[1].textContent).toContain("orders.productPicker.variantLeft");
        expect(cells[2].textContent).toContain("orders.productPicker.variantSoldOut");
        expect(screen.queryByText("XL / أسود")).toBeNull();
    });

    it("hands back each size picked as its own line, at the size's price and picture", () => {
        setProducts([SHIRT]);
        const { onPick } = renderPicker();
        fireEvent.click(screen.getByText("قميص قطن"));
        const size = (i: number) => screen.getAllByTestId("picker-size-cell")[i];
        fireEvent.click(within(size(0)).getAllByRole("button")[0]);
        fireEvent.click(within(size(1)).getAllByRole("button")[0]);
        // The size grid: each size keeps its own number; the plus adds one more M.
        const mCell = screen.getAllByTestId("picker-size-cell")[1];
        fireEvent.click(within(mCell).getByRole("button", { name: /manyItems\.size\.more/ }));
        expect(within(mCell).getByTestId("picker-size-qty").textContent).toBe("2");
        fireEvent.click(screen.getByRole("button", { name: /orders\.productPicker\.add/ }));

        // Both sizes at once, so whatever follows the order's lines is worked out once.
        expect(onPick).toHaveBeenCalledTimes(1);
        const picked = onPick.mock.calls[0][0];
        expect(picked).toHaveLength(2);
        expect(picked).toContainEqual(expect.objectContaining({
            product_id: "shirt", variant_id: "v-s", variant_name: "S / أسود", name: "قميص", price: 25000, quantity: 1,
            image_url: "https://img/shirt.jpg",
        }));
        expect(picked).toContainEqual(expect.objectContaining({
            product_id: "shirt", variant_id: "v-m", variant_name: "M / أسود", price: 27000, quantity: 2,
            image_url: "https://img/m.jpg",
        }));
    });

    it("takes a size back out when its number goes to zero", () => {
        setProducts([SHIRT]);
        renderPicker();
        fireEvent.click(screen.getByText("قميص قطن"));
        const sCell = screen.getAllByTestId("picker-size-cell")[0];
        fireEvent.click(within(sCell).getAllByRole("button")[0]);
        fireEvent.click(within(sCell).getByRole("button", { name: /manyItems\.size\.less/ }));
        expect(within(sCell).getByTestId("picker-size-qty").textContent).toBe("0");
        expect((screen.getByRole("button", { name: /orders\.productPicker\.add/ }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("cannot add the product itself without a size", () => {
        setProducts([SHIRT]);
        renderPicker();
        fireEvent.click(screen.getByText("قميص قطن"));

        expect((screen.getByRole("button", { name: /orders\.productPicker\.add/ }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("offers sizes in the order the stock count lists them, also when none has a display order", () => {
        // Sizes made on the product page all have display_order 0 and come back from the database in no set order.
        const tied = makeProduct({
            id: "tee", name: "تيشيرت قطن أسود",
            variants: [
                variant("t-m", "M", { created_at: "2026-11-20T09:15:02.5+00:00" }),
                variant("t-l", "L", { created_at: "2026-11-20T09:15:03+00:00" }),
                variant("t-s", "S", { created_at: "2026-11-20T09:15:02.123456+00:00" }),
            ],
        });
        expect(sellableVariants(tied).map((v) => v.name)).toEqual(["S", "M", "L"]);
        expect(sellableVariants(tied)).toEqual(sizesOnSale(tied));
        expect(sellableVariants(SHIRT).map((v) => v.id)).toEqual(sizesOnSale(SHIRT).map((v) => v.id));
    });
});

describe("ProductPicker search", () => {
    const ENVOY = makeProduct({ id: "e1", name: "عطر انفوي بلو", short_name: "انفوي", sku: "ENV-01" });
    const FUSION = makeProduct({ id: "u1", name: "عطر فيوجن" });

    const type = (text: string) => fireEvent.change(screen.getByPlaceholderText("orders.productPicker.search"), { target: { value: text } });

    it("starts with the cursor in the search box", () => {
        setProducts([ENVOY]);
        renderPicker();
        expect(document.activeElement).toBe(screen.getByPlaceholderText("orders.productPicker.search"));
    });

    it("finds a product when the letters are typed another way", () => {
        setProducts([ENVOY, FUSION]);
        renderPicker();
        type("انفوى");
        expect(shownName("عطر انفوي بلو")).not.toBeNull();
        expect(shownName("عطر فيوجن")).toBeNull();
    });

    it("finds a product by its code", () => {
        setProducts([ENVOY, FUSION]);
        renderPicker();
        type("env-01");
        expect(shownName("عطر انفوي بلو")).not.toBeNull();
        expect(shownCount()).toContain("orders.productPicker.results(1)");
    });

    it("marks the searched word inside the name", () => {
        setProducts([ENVOY]);
        renderPicker();
        type("انفوى");
        expect(document.querySelector("mark")?.textContent).toBe("انفوي");
    });

    it("clears the search in one press", () => {
        setProducts([ENVOY, FUSION]);
        renderPicker();
        type("انفوي");
        fireEvent.click(screen.getByRole("button", { name: "orders.productPicker.clearSearch" }));
        expect(shownName("عطر فيوجن")).not.toBeNull();
    });
});

describe("ProductPicker list parts and summary", () => {
    const A = makeProduct({ id: "a", name: "عطر ألف", price: 10000 });
    const B = makeProduct({ id: "b", name: "عطر باء", price: 25000 });

    it("titles what sold in the last 30 days, says how many, and lists the rest under its own title", () => {
        setProducts([A, B]);
        recentLines = [{ product_id: "b", quantity: 7 }];
        renderPicker();

        expect(screen.getByText("orders.productPicker.top")).toBeDefined();
        expect(screen.getByText("orders.productPicker.rest")).toBeDefined();
        expect(screen.getByText("orders.productPicker.sold(7)")).toBeDefined();
    });

    it("shows no titles when nothing sold, and none while searching", () => {
        setProducts([A, B]);
        renderPicker();
        expect(screen.queryByText("orders.productPicker.top")).toBeNull();

        cleanup();
        recentLines = [{ product_id: "b", quantity: 7 }];
        renderPicker();
        fireEvent.change(screen.getByPlaceholderText("orders.productPicker.search"), { target: { value: "عطر" } });
        expect(screen.queryByText("orders.productPicker.top")).toBeNull();
    });

    it("says how many pieces are picked and what they come to", () => {
        setProducts([A, B]);
        renderPicker();
        fireEvent.click(screen.getByText("عطر ألف"));
        fireEvent.click(screen.getByText("عطر باء"));
        const summary = screen.getByTestId("picker-summary").textContent ?? "";
        expect(summary).toContain("orders.productPicker.pieces(2)");
        expect(summary).toContain("35,000");
    });

    it("marks stock that is low, and stock that is gone", () => {
        setProducts([
            makeProduct({ id: "l", name: "قليل", stock_quantity: 3, low_stock_threshold: 5 }),
            makeProduct({ id: "o", name: "نافد", stock_quantity: 0 }),
        ]);
        renderPicker();
        expect(screen.getAllByTestId("picker-stock").map((element) => element.textContent))
            .toEqual(["orders.productPicker.stock.low(3)", "orders.productPicker.stock.out"]);
    });
});
