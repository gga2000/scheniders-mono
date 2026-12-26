// =====================================================================
// axe over the shared windows and the merchant app's busiest screens
// =====================================================================
// Catches what a screen reader cannot use: a control without a name, a field
// without a label, broken lists and tables, aria that means nothing. Two
// checks are off because jsdom draws nothing to measure: colour contrast and
// target size. Add a screen here when it is one people work in all day.
// =====================================================================

import type { ComponentProps, ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@scheniders/ui/dialog";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { Order } from "@/lib/supabase";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
    usePathname: () => "/orders",
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: null, user: null, tenantId: "t1", role: "admin", permissions: [] }) }));
vi.mock("@/components/providers/orders-provider", () => ({
    useOrdersContext: () => ({ updateOrder: async () => ({ success: true }) }),
}));
const catalogue = vi.hoisted(() => ({
    products: [
        { id: "p1", name: "Oud perfume", price: 25000, stock_quantity: 5, reserved_quantity: 0, status: "active", product_type: "physical", is_archived: false },
    ],
}));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: catalogue.products, loading: false }) }));
vi.mock("@/hooks/use-order-drafts", () => ({
    useOrderDrafts: () => ({ data: [] }),
    useOrderDraftActions: () => ({ save: async () => undefined, remove: async () => undefined }),
}));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: vi.fn(async () => Response.json({ success: false })) }));
// Panels that read the shop's own history or its courier.
vi.mock("@/components/orders/order-customer-risk-panel", () => ({ OrderCustomerRiskPanel: () => null }));
vi.mock("@/components/orders/prime-district-field", () => ({ PrimeDistrictField: () => null }));

import { NotificationCenter } from "@/components/ui/notification-center";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ModalShell } from "@/components/customers/modals/modal-shell";
import { CancellationReasonDialog } from "@/components/orders/cancellation-reason-dialog";
import { CreateOrderWindowCustomer } from "@/components/orders/create-order/create-order-window-customer";
import { CreateOrderWindowProducts } from "@/components/orders/create-order/create-order-window-products";
import { useCreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { useCreateOrderMoney } from "@/components/orders/create-order/use-create-order-money";
import { OrderCard } from "@/components/orders/order-card";
import { ProductPicker } from "@/components/orders/product-picker";
import { VirtualizedOrderTable } from "@/components/orders/virtualized-order-table";
import { BulkCategoryConfirmDialog } from "@/components/products/bulk-category-confirm-dialog";
import { OrderBumpsSection } from "@/components/products/editor/order-bumps-section";
import { VariantMatrixTable } from "@/components/products/editor/variant-matrix-table";

const noop = () => {};

const order = {
    id: "o1",
    order_id: "4261207012",
    customer_name: "Hussein Ali",
    phone: "07701234567",
    city: "بغداد",
    address: "الكرادة",
    status: "new",
    total_price: 25000,
    created_at: "2026-12-07T09:00:00Z",
    items: [{ product_id: "p1", name: "Oud perfume", price: 25000, quantity: 1 }],
} as unknown as Order;

beforeEach(() => {
    // Tailwind is not loaded here; without this a hidden file input counts as shown.
    document.head.innerHTML = "<style>.hidden { display: none }</style>";
    localStorage.setItem("schneiders_language", "en");
    vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }));
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        },
    );
    // Every row of a virtual list lays out at one height.
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(60);
    Element.prototype.scrollIntoView = noop;
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function show(node: ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
    return render(
        <QueryClientProvider client={client}>
            <LanguageProvider>{node}</LanguageProvider>
        </QueryClientProvider>,
    );
}

async function violations(): Promise<string[]> {
    const result = await axe.run(document.body, {
        runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false } },
        resultTypes: ["violations"],
    });
    return result.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 200)}`));
}

describe("windows", () => {
    it.each<[string, ReactElement]>([
        [
            "the shared dialog",
            <Dialog key="d" open>
                <DialogContent>
                    <DialogTitle>Title</DialogTitle>
                    <DialogDescription>What it does</DialogDescription>
                </DialogContent>
            </Dialog>,
        ],
        ["the phone's bottom sheet", <BottomSheet key="b" open onOpenChange={noop} title="Sort"><button type="button">Newest</button></BottomSheet>],
        ["the customer windows' shell", <ModalShell key="m" isOpen onClose={noop} title="Edit customer">fields</ModalShell>],
        ["why an order is cancelled", <CancellationReasonDialog key="c" open onClose={noop} onConfirm={noop} order={order} />],
        ["pick a product", <ProductPicker key="p" open onClose={noop} onPick={noop} />],
        [
            "move products to a category",
            <BulkCategoryConfirmDialog key="k" open onOpenChange={noop} productIds={["p1"]} targetCategoryId="c1" targetCategoryName="Perfume" previewNames={["Oud"]} />,
        ],
    ])("%s", async (_name, window) => {
        show(window);
        await screen.findByRole("dialog");
        expect(await violations()).toEqual([]);
    });
});

describe("orders", () => {
    it("the activity bell", async () => {
        show(<NotificationCenter />);
        expect(await violations()).toEqual([]);
    });

    it.each([0, 1, 2] as const)("a card people can tick, size %s: the tick box says which order", async (compact) => {
        const onToggleSelection = vi.fn();
        show(<OrderCard order={order} loadingId={null} onStatusUpdate={noop} onViewDetails={noop} onToggleSelection={onToggleSelection} onTogglePin={noop} compact={compact} />);
        const boxes = screen.getAllByRole("checkbox", { name: /4261207012/ });
        expect(boxes.length).toBeGreaterThan(0);
        expect(screen.getAllByRole("checkbox")).toHaveLength(boxes.length);
        fireEvent.click(boxes[boxes.length - 1]);
        expect(onToggleSelection).toHaveBeenCalledWith("o1");
        expect(await violations()).toEqual([]);
    });

    it("the table: tick boxes have names, headers sort by button and say how the table is sorted", async () => {
        const toggleSort = vi.fn();
        const props = {
            groupedOrders: { all: [order] },
            groupBy: "none",
            displayedOrders: [order],
            sortConfig: { key: "amount", direction: "desc" },
            toggleSort,
            selectedOrders: new Set<string>(),
            selectAll: noop,
            toggleOrderSelection: noop,
            togglePin: noop,
            setSelectedOrder: noop,
            setIsModalOpen: noop,
            setDuplicateOrder: noop,
            setShowDuplicateModal: noop,
            modePrice: 25000,
            updateOrderStatus: async () => undefined,
            getRiskLevel: () => null,
            columnFilters: {},
            setColumnFilters: noop,
            openFilterColumn: null,
            setOpenFilterColumn: noop,
            availableCities: [],
            availableProducts: [],
            filters: {},
            setFilters: noop,
        } as unknown as ComponentProps<typeof VirtualizedOrderTable>;
        const { container } = show(<VirtualizedOrderTable {...props} />);
        await waitFor(() => expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(1));
        expect(screen.getByRole("checkbox", { name: /4261207012/ })).toBeTruthy();

        const sorted = container.querySelectorAll<HTMLElement>('[aria-sort="descending"]');
        expect(sorted).toHaveLength(1);
        const [sortButton] = within(sorted[0]).getAllByRole("button");
        fireEvent.click(sortButton);
        expect(toggleSort).toHaveBeenCalledTimes(1);
        expect(toggleSort.mock.calls[0][0]).toBe("amount");
        expect(await violations()).toEqual([]);
    });

    it("New order after it is refused", async () => {
        function NewOrder() {
            const m = useCreateOrderModel({ open: true, onClose: noop, onCreate: async () => ({ success: true }) });
            const money = useCreateOrderMoney(m);
            return (
                <>
                    <button type="button" onClick={() => m.handleOrderTypeChange("delivery")}>by courier</button>
                    <button type="button" onClick={() => void m.handleCreate()}>refuse it</button>
                    <CreateOrderWindowCustomer m={m} />
                    <CreateOrderWindowProducts m={m} money={money} />
                </>
            );
        }
        const { container } = show(<NewOrder />);
        fireEvent.click(screen.getByRole("button", { name: "by courier" }));
        fireEvent.click(screen.getByRole("button", { name: "refuse it" }));
        expect(screen.getAllByRole("alert").length).toBeGreaterThan(2);
        const wrong = [...container.querySelectorAll<HTMLElement>("[aria-invalid]")];
        expect(wrong.length).toBeGreaterThan(0);
        for (const field of wrong) {
            expect(document.getElementById(field.getAttribute("aria-describedby") ?? "")?.getAttribute("role")).toBe("alert");
        }
        await waitFor(() => expect(document.activeElement).toBe(wrong[0]));
        expect(await violations()).toEqual([]);
    });
});

describe("products", () => {
    it("the sizes table", async () => {
        const row = { price: 25000, cost: 10000, stock_quantity: 4, is_enabled: true };
        show(
            <VariantMatrixTable
                variants={[
                    { ...row, name: "50ml", sku: "OUD-50", option_values: { Size: "50ml" } },
                    { ...row, name: "100ml", sku: "OUD-100", option_values: { Size: "100ml" } },
                ]}
                options={[{ name: "Size", values: ["50ml", "100ml"] }]}
                onUpdateVariant={noop}
                onBulkUpdateVariants={noop}
                onApplyToAll={noop}
                onDeleteVariants={noop}
                productPrice={25000}
                productCost={10000}
                showCost
            />,
        );
        expect(await violations()).toEqual([]);
    });

    it("offers beside a product", async () => {
        show(
            <OrderBumpsSection
                bumps={[{ bump_product_id: "p1", bump_product_name: "Oud perfume", bump_product_price: 25000, discount_percentage: 10, headline: "", description: "", display_order: 0, is_active: true }]}
                onChange={noop}
            />,
        );
        for (const toggle of screen.queryAllByRole("button", { expanded: false })) fireEvent.click(toggle);
        expect(await violations()).toEqual([]);
    });
});
