// @vitest-environment jsdom
// The cancel / reject dialog (redesign, Ali 2026-12-03): the free-text reason
// sits last, the "what happens" panel tells stock and Shield trust before
// anyone confirms, and the "our fault" switch shows only for a reason that
// costs the customer Trust points.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { OrderReason } from "@/lib/order-reasons";
import type { Order } from "@/types/order";

const REASONS: OrderReason[] = [
    { id: "r-other", kind: "cancel", label_ar: "سبب ثاني", label_en: null, sort_order: 0, is_active: true, is_system: true, requires_note: true },
    { id: "r-cancelled", kind: "cancel", label_ar: "الزبون لغى", label_en: null, sort_order: 1, is_active: true, is_system: false, requires_note: false, color: "amber" },
    { id: "r-unavailable", kind: "cancel", label_ar: "المنتج مو متوفر", label_en: null, sort_order: 2, is_active: true, is_system: false, requires_note: false },
    { id: "r-off", kind: "cancel", label_ar: "مخفي", label_en: null, sort_order: 3, is_active: false, is_system: false, requires_note: false },
];

let counting: Set<string> | undefined = new Set(["الزبون لغى"]);

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, vars?: Record<string, string | number>) =>
            vars ? `${key}(${Object.values(vars).join(",")})` : key,
        language: "ar",
    }),
}));
// Plans round 8: what Start sees is driven by `plan.allowed`.
const plan = vi.hoisted(() => ({ allowed: true, show: vi.fn() }));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: plan.allowed, needs: "growth", plan: plan.allowed ? "growth" : "starter" }),
}));
vi.mock("@/store/use-upgrade-store", () => ({
    useUpgradeStore: (pick: (s: { show: (feature: string) => void }) => unknown) => pick({ show: plan.show }),
}));
vi.mock("@/components/plans/plan-gate", () => ({
    PlanTabLock: ({ feature }: { feature: string }) => (plan.allowed ? null : <span data-testid={`plan-tab-lock-${feature}`} />),
}));
let isAdmin = false;
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => isAdmin }) }));
vi.mock("@/hooks/use-order-reasons", () => ({
    useOrderReasons: () => ({ reasons: REASONS, isFallback: false, isLoading: false }),
    useReasonUsage: () => ({ usage: { counts: { "id:r-cancelled": 90 }, total: 90 } }),
}));
vi.mock("@/hooks/use-shield-excuse", () => ({
    useShieldCountingReasons: () => ({ data: counting }),
}));
vi.mock("@/components/orders/reason-list-editor", () => ({ ReasonListEditor: () => null }));

import { CancellationReasonDialog } from "./cancellation-reason-dialog";

afterEach(() => {
    cleanup();
    isAdmin = false;
    plan.allowed = true;
    plan.show.mockClear();
    counting = new Set(["الزبون لغى"]);
});

const P1 = "11111111-1111-4111-8111-111111111111";

function order(status: Order["status"]): Order {
    return {
        id: "o1",
        order_id: "4261203001",
        sequence_number: 4459,
        customer_name: "محمد",
        status,
        price: 44750,
        is_return: false,
        items: [{ id: "l1", name: "عطر", quantity: 2, price: 22375, product_id: P1 }],
    } as unknown as Order;
}

function renderDialog(status: Order["status"] = "confirmed") {
    const onConfirm = vi.fn();
    render(
        <CancellationReasonDialog open onClose={() => {}} onConfirm={onConfirm} orderId="4459" order={order(status)} type="cancel" />,
    );
    return onConfirm;
}

describe("CancellationReasonDialog", () => {
    it("lists active reasons with the free-text one last", () => {
        renderDialog();
        const labels = screen.getAllByRole("radio").map((r) => r.getAttribute("aria-label"));
        expect(labels).toEqual(["الزبون لغى", "المنتج مو متوفر", "سبب ثاني"]);
    });

    it("puts the order number, customer and pieces in the header", () => {
        renderDialog();
        expect(screen.getByRole("heading", { name: "orders.cxl.cancelTitleNo(4459)" })).toBeTruthy();
        expect(screen.getByText("محمد")).toBeTruthy();
        expect(screen.getByText("orders.card.totalPieces(2)")).toBeTruthy();
    });

    it("says a confirmed order's pieces go back on sale, and a new order's stock stays", () => {
        renderDialog("confirmed");
        expect(screen.getByText("orders.cxl.fx.release(2)")).toBeTruthy();
        cleanup();
        renderDialog("new");
        expect(screen.getByText("orders.cxl.fx.stockSame")).toBeTruthy();
        expect(screen.getByText("orders.cxl.fx.stockNotHeld")).toBeTruthy();
    });

    it("offers the our-fault switch for a reason that costs trust, and sends it", () => {
        const onConfirm = renderDialog();
        fireEvent.click(screen.getByRole("radio", { name: "الزبون لغى" }));
        expect(screen.getByText("orders.cxl.fx.trustCounts")).toBeTruthy();
        fireEvent.click(screen.getByRole("switch", { name: "shield.excuse.switch" }));
        expect(screen.getByText("orders.cxl.fx.trustExcused")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: /orders\.cxl\.confirmCancel/ }));
        expect(onConfirm).toHaveBeenCalledWith("الزبون لغى", "r-cancelled", true);
    });

    it("hides the switch for a reason that never costs trust, and never sends our-fault", () => {
        const onConfirm = renderDialog();
        fireEvent.click(screen.getByRole("radio", { name: "الزبون لغى" }));
        fireEvent.click(screen.getByRole("switch", { name: "shield.excuse.switch" }));
        fireEvent.click(screen.getByRole("radio", { name: "المنتج مو متوفر" }));
        expect(screen.getByText("orders.cxl.fx.trustSafe")).toBeTruthy();
        expect(screen.queryByRole("switch")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /orders\.cxl\.confirmCancel/ }));
        expect(onConfirm).toHaveBeenCalledWith("المنتج مو متوفر", "r-unavailable", false);
    });

    it("keeps the switch when the trust check has no answer", () => {
        counting = undefined;
        renderDialog();
        fireEvent.click(screen.getByRole("radio", { name: "المنتج مو متوفر" }));
        expect(screen.getByRole("switch", { name: "shield.excuse.switch" })).toBeTruthy();
    });

    it("needs a typed reason for the free-text one", () => {
        const onConfirm = renderDialog();
        fireEvent.click(screen.getByRole("radio", { name: "سبب ثاني" }));
        const confirm = screen.getByRole("button", { name: /orders\.cxl\.confirmCancel/ }) as HTMLButtonElement;
        expect(confirm.disabled).toBe(true);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "  الزبون سافر  " } });
        expect(confirm.disabled).toBe(false);
        fireEvent.click(confirm);
        expect(onConfirm).toHaveBeenCalledWith("الزبون سافر", "r-other", false);
    });
});

describe("CancellationReasonDialog on Start (orders.pro locked)", () => {
    it("hides the use counts and opens Team's panel from the edit pencil", () => {
        plan.allowed = false;
        isAdmin = true;
        renderDialog();
        expect(screen.queryByTitle("orders.cxl.timesUsed(90)")).toBeNull();
        expect(screen.getByTestId("plan-tab-lock-orders.pro")).toBeDefined();
        fireEvent.click(screen.getByRole("button", { name: "orders.cxl.editReasons" }));
        expect(plan.show).toHaveBeenCalledWith("orders.pro");
        // Picking a reason stays open.
        expect(screen.getAllByRole("radio")).toHaveLength(3);
    });
});
