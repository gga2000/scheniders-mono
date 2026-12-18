import { describe, it, expect, vi, afterEach } from "vitest";
import { render as rtlRender, screen, cleanup, fireEvent } from "@testing-library/react";
import type { ReactElement } from "react";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { Order } from "@/types/order";
import { ReturnDetailPanel } from "./return-detail-panel";

vi.mock("qrcode", () => ({ default: { toDataURL: () => Promise.resolve("") } }));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (s: string) => s }));
vi.mock("@/hooks/use-order-reasons", () => ({
    useOrderReasons: () => ({ reasons: [{ id: "r1", label_ar: "رفض العميل" }, { id: "r2", label_ar: "الهاتف مغلق" }] }),
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ profile: null, user: null, tenantId: "t1" }) }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => false }) }));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeature: () => ({ allowed: true }) }));
vi.mock("@/components/orders/risk-badge", () => ({ RiskBadge: () => null }));
vi.mock("@/components/plans/plan-gate", () => ({ PlanTabLock: () => null }));

const order = {
    id: "o1",
    order_id: "4261212014",
    customer_name: "Zaid",
    phone: "07700000000",
    status: "in_transit",
    is_return: false,
    items: [{ name: "Envoy", quantity: 1, price: 29750, product_id: "p1" }],
} as unknown as Order;

const render = (ui: ReactElement) => rtlRender(ui, { wrapper: LanguageProvider });
afterEach(cleanup);

const confirmButton = () => screen.getByRole("button", { name: /confirm|أكّد|تأكيد|ثبّت/i });

describe("ReturnDetailPanel with the courier's reason", () => {
    it("files Prime's reason without asking for one", () => {
        const onConfirm = vi.fn();
        render(<ReturnDetailPanel order={order} isAnomaly={false} isProcessing={false} courierReason="رفض الطلب" onConfirm={onConfirm} onSkip={vi.fn()} />);
        expect(screen.getByTestId("return-courier-reason").textContent).toContain("رفض الطلب");
        expect(screen.queryByRole("radiogroup")).toBeNull();
        fireEvent.click(confirmButton());
        expect(onConfirm).toHaveBeenCalledWith("رفض الطلب", [{ product_id: "p1", quantity: 1, dest: "restock" }]);
    });

    it("lets the desk change it, with Prime's reason still one tap away", () => {
        const onConfirm = vi.fn();
        render(<ReturnDetailPanel order={order} isAnomaly={false} isProcessing={false} courierReason="رفض الطلب" onConfirm={onConfirm} onSkip={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: /change it|غيّره/i }));
        const chips = screen.getAllByRole("radio").map((c) => c.textContent);
        expect(chips).toEqual(["رفض الطلب", "رفض العميل", "الهاتف مغلق"]);
        fireEvent.click(screen.getByRole("radio", { name: "الهاتف مغلق" }));
        fireEvent.click(confirmButton());
        expect(onConfirm).toHaveBeenCalledWith("الهاتف مغلق", expect.any(Array));
    });

    it("still asks when the courier gave no reason", () => {
        render(<ReturnDetailPanel order={order} isAnomaly={false} isProcessing={false} courierReason={null} onConfirm={vi.fn()} onSkip={vi.fn()} />);
        expect(screen.queryByTestId("return-courier-reason")).toBeNull();
        expect(screen.getAllByRole("radio")).toHaveLength(2);
        expect((confirmButton() as HTMLButtonElement).disabled).toBe(true);
    });

    it("says a parcel Prime is bringing back is coming back, not out for delivery", () => {
        render(<ReturnDetailPanel order={order} isAnomaly={false} isProcessing={false} primeReturning onConfirm={vi.fn()} onSkip={vi.fn()} />);
        expect(screen.getByText(/coming back|^راجع$/i)).toBeTruthy();
        expect(screen.queryByText("in_transit")).toBeNull();
    });
});
