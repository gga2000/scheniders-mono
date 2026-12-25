import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { pulseMap } from "@/lib/products/stock-pulse";
import type { Product } from "@/types/product";

const world = vi.hoisted(() => ({
    rights: [] as string[],
    part: null as string | null,
    replace: vi.fn(),
    pulse: { data: undefined as unknown, isError: false, refetch: vi.fn() },
    askedExits: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: world.replace }), useSearchParams: () => new URLSearchParams(world.part ? { part: world.part } : {}) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ language: "en", t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k) }),
    useTextDir: () => "ltr",
}));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: (p: string) => world.rights.includes(p) }) }));
vi.mock("@/components/providers/financial-visibility-provider", () => ({ useFinancialVisibility: () => ({ revealed: true }) }));
vi.mock("@/components/ui/reveal-toggle", () => ({ RevealToggle: () => <i data-testid="eye" /> }));
vi.mock("@/components/plans/plan-gate", () => ({ PlanGate: ({ feature }: { feature: string }) => <i data-testid={`gate-${feature}`} />, PlanTabLock: () => null }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: PRODUCTS, pending: false }) }));
vi.mock("@/hooks/use-stock-pulse", () => ({ useStockPulse: () => world.pulse }));
vi.mock("@/hooks/use-supplier-links", () => ({ useSupplierLinks: () => ({ data: new Map(), isError: false, refetch: vi.fn() }) }));
vi.mock("@/hooks/use-orders-on-the-way", () => ({ useOrdersOnTheWay: () => ({ data: { orders: [], coming: new Map() }, isError: false, refetch: vi.fn() }) }));
vi.mock("@/hooks/use-stock-exits", () => ({
    useStockExitMonths: (enabled: boolean) => {
        world.askedExits(enabled);
        return { data: enabled ? [] : undefined, isError: false, refetch: vi.fn() };
    },
    useStockExitLines: () => ({ data: [], isError: false }),
}));

import { PERMISSIONS } from "@/lib/permissions";
import { StockTab } from "./stock-tab";

const product = (id: string, stock: number) => ({ id, name: id, price: 20000, cost: 8000, stock_quantity: stock, reserved_quantity: 0, product_type: "physical", created_at: "2025-01-01T00:00:00Z" }) as Product;
// The boxes the shop packs with are no goods: half its stock's money, and none of it counts here.
const PRODUCTS = [product("Sleeper", 40), product("Seller", 4), { ...product("Boxes", 40), is_supply: true }];
const row = (productId: string, sold30: number, sold90: number) => ({ productId, variantId: null, sold30, sold90, lastSoldAt: sold30 ? new Date().toISOString() : null, lastInAt: null, shelf30: 30, shelf90: 90 });

beforeEach(() => {
    vi.clearAllMocks();
    world.rights = [];
    world.part = null;
    world.pulse.isError = false;
    world.pulse.data = pulseMap([row("Sleeper", 0, 0), row("Seller", 30, 90)]);
});
afterEach(cleanup);

it("shows someone who only looks what sleeps, in pieces, and nothing else", () => {
    world.part = "exits";
    render(<StockTab />);
    expect(screen.getAllByRole("tab")).toHaveLength(1);
    expect(screen.getByRole("tab").textContent).toContain("40");
    expect(screen.getByRole("tabpanel").textContent).toContain("Sleeper");
    expect(screen.getByRole("tabpanel").textContent).not.toContain("IQD");
    expect(screen.queryByTestId("eye")).toBeNull();
    // The months are not even asked for: the database would refuse them.
    expect(world.askedExits).toHaveBeenCalledWith(false);
});

it("gives the owner all three, counts the sleeping money, and never asks to buy what sleeps", () => {
    world.rights = [PERMISSIONS.EDIT_PRODUCTS, PERMISSIONS.MANAGE_PRODUCTS];
    render(<StockTab />);
    const [sleep, order] = screen.getAllByRole("tab");
    expect(sleep.textContent).toContain("320,000");
    expect(screen.getByRole("tabpanel").textContent).toContain("stockTab.sleep.share 91");
    expect(order.textContent).toContain("stockTab.unit.products 1");
    fireEvent.click(order);
    expect(world.replace).toHaveBeenCalledWith("/products?tab=stock&part=order", { scroll: false });
});

it("keeps ordering behind the plan that has it", () => {
    world.rights = [PERMISSIONS.EDIT_PRODUCTS];
    world.part = "order";
    render(<StockTab />);
    expect(screen.getByTestId("gate-stock.pro")).toBeTruthy();
});

it("says which parts' numbers did not come, keeps the part that needs none of them, and asks again", () => {
    world.rights = [PERMISSIONS.EDIT_PRODUCTS, PERMISSIONS.MANAGE_PRODUCTS];
    world.pulse.isError = true;
    world.pulse.data = undefined;
    world.part = "exits";
    render(<StockTab />);
    const [sleep, order, exits] = screen.getAllByRole("tab");
    for (const card of [sleep, order]) expect(card.textContent).toContain("stockTab.failed");
    expect(exits.textContent).toContain("stockTab.exits.none");
    expect(screen.getByRole("tabpanel").textContent).toContain("stockTab.exits.emptyTitle");
    cleanup();
    world.part = null;
    render(<StockTab />);
    fireEvent.click(within(screen.getByRole("tabpanel")).getByRole("button"));
    expect(world.pulse.refetch).toHaveBeenCalled();
});

it("leaves the numbers on the screen when only their refresh failed", () => {
    world.pulse.isError = true;
    render(<StockTab />);
    expect(screen.getByRole("tabpanel").textContent).toContain("Sleeper");
});
