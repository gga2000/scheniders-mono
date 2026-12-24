import { describe, it, expect, vi, afterEach } from "vitest";
import { render as rtlRender, screen, cleanup, fireEvent, within } from "@testing-library/react";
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
vi.mock("@/hooks/use-order-serials", () => ({ useOrderSerials: () => ({ data: [] }) }));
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

const openPicker = () => fireEvent.click(screen.getByTestId("return-reason-picker"));
// Reasons in the picker's list (the per-piece shelf menu has <option>s too).
const reasonOptions = () => within(screen.getByRole("listbox")).queryAllByRole("option");

describe("ReturnDetailPanel with the courier's reason", () => {
    it("files Prime's reason without asking for one", () => {
        const onConfirm = vi.fn();
        render(<ReturnDetailPanel order={order} isAnomaly={false} isProcessing={false} courierReason="رفض الطلب" onConfirm={onConfirm} onSkip={vi.fn()} />);
        expect(screen.getByTestId("return-reason-picker").textContent).toContain("رفض الطلب");
        expect(screen.getByTestId("return-courier-reason")).toBeTruthy();
        expect(screen.queryByRole("listbox")).toBeNull();
        fireEvent.click(confirmButton());
        expect(onConfirm).toHaveBeenCalledWith("رفض الطلب", [{ product_id: "p1", quantity: 1, dest: "restock" }]);
    });

    it("opens one list with Prime's reason first, and the pick replaces it", () => {
        const onConfirm = vi.fn();
        render(<ReturnDetailPanel order={order} isAnomaly={false} isProcessing={false} courierReason="رفض الطلب" onConfirm={onConfirm} onSkip={vi.fn()} />);
        openPicker();
        const options = reasonOptions();
        expect(options.map((o) => o.textContent?.startsWith("رفض الطلب") ? "رفض الطلب" : o.textContent)).toEqual(["رفض الطلب", "رفض العميل", "الهاتف مغلق"]);
        expect(options[0].getAttribute("aria-selected")).toBe("true");
        fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: "الهاتف مغلق" }));
        expect(screen.queryByRole("listbox")).toBeNull();
        expect(screen.getByTestId("return-reason-picker").textContent).toContain("الهاتف مغلق");
        expect(screen.queryByTestId("return-courier-reason")).toBeNull();
        fireEvent.click(confirmButton());
        expect(onConfirm).toHaveBeenCalledWith("الهاتف مغلق", expect.any(Array));
    });

    it("finds a reason by typing part of it", () => {
        render(<ReturnDetailPanel order={order} isAnomaly={false} isProcessing={false} courierReason={null} onConfirm={vi.fn()} onSkip={vi.fn()} />);
        openPicker();
        const search = screen.getByRole("textbox");
        fireEvent.change(search, { target: { value: "مغلق" } });
        expect(reasonOptions().map((o) => o.textContent)).toEqual(["الهاتف مغلق"]);
        fireEvent.keyDown(search, { key: "Enter" });
        expect(screen.getByTestId("return-reason-picker").textContent).toContain("الهاتف مغلق");
        openPicker();
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "zzz" } });
        expect(reasonOptions()).toHaveLength(0);
        expect(screen.getByText(/no reason by that name|ماكو سبب/i)).toBeTruthy();
    });

    it("still asks when the courier gave no reason", () => {
        render(<ReturnDetailPanel order={order} isAnomaly={false} isProcessing={false} courierReason={null} onConfirm={vi.fn()} onSkip={vi.fn()} />);
        expect(screen.queryByTestId("return-courier-reason")).toBeNull();
        expect(screen.getByTestId("return-reason-picker").textContent).toMatch(/pick a reason|اختار السبب/i);
        expect((confirmButton() as HTMLButtonElement).disabled).toBe(true);
        openPicker();
        expect(reasonOptions()).toHaveLength(2);
    });

    it("says a parcel Prime is bringing back is coming back, not out for delivery", () => {
        render(<ReturnDetailPanel order={order} isAnomaly={false} isProcessing={false} primeReturning onConfirm={vi.fn()} onSkip={vi.fn()} />);
        expect(screen.getByText(/coming back|^راجع$/i)).toBeTruthy();
        expect(screen.queryByText("in_transit")).toBeNull();
    });
});
