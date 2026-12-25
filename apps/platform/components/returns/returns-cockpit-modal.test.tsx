import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render as rtlRender, screen, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { Order } from "@/types/order";
import type { ScannedReturn } from "@/hooks/use-returns-session";
import { ReturnsCockpitModal } from "./returns-cockpit-modal";

const H = vi.hoisted(() => ({
    items: [] as unknown[],
    selectedKey: null as string | null,
    markProcessed: vi.fn(),
    markUnprocessed: vi.fn(),
    process: vi.fn(),
    undo: vi.fn(),
}));

vi.mock("qrcode", () => ({ default: { toDataURL: () => Promise.resolve("") } }));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (s: string) => s }));
vi.mock("@/hooks/use-order-reasons", () => ({ useOrderReasons: () => ({ reasons: [{ id: "r1", label_ar: "رفض العميل" }] }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ profile: null, user: null, tenantId: "t1" }) }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => false }) }));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeature: () => ({ allowed: true }) }));
vi.mock("@/hooks/use-prime-queues", () => ({ usePrimeQueues: () => ({ connected: false, data: null, queues: null }) }));
vi.mock("@/components/orders/risk-badge", () => ({ RiskBadge: () => null }));
vi.mock("@/components/plans/plan-gate", () => ({ PlanTabLock: () => null }));
vi.mock("@/hooks/use-returns-session", () => ({
    useReturnsSession: () => ({
        items: H.items, selectedKey: H.selectedKey, setSelectedKey: vi.fn(), pairingUrl: "", phoneConnected: false,
        counts: { scanned: H.items.length, processed: 0, anomalies: 0 },
        markProcessed: H.markProcessed, markUnprocessed: H.markUnprocessed,
        removeItem: vi.fn(), clearSession: vi.fn(), addByOrderId: vi.fn(), refreshItem: vi.fn(),
    }),
}));
vi.mock("@/hooks/use-process-return", () => ({
    useProcessReturn: () => ({ mutate: H.process, isPending: false }),
    useUndoReturn: () => ({ mutate: H.undo, isPending: false }),
}));
vi.mock("@/hooks/use-after-sale-intake", () => ({
    useAfterSaleIntake: () => ({
        isLoading: false, error: null,
        data: {
            overdueDays: 10,
            takenIn: [],
            items: [
                { id: "l1", name: "Body mist", variant_name: null, qty: 1, amount: 9000, created_at: new Date().toISOString(), child: { id: "rtn-uuid", order_id: "RTN-1-1", status: "in_transit", customer_name: "Noor", is_return: true } },
                { id: "l2", name: "Other order's piece", variant_name: null, qty: 1, amount: 9000, created_at: new Date().toISOString(), child: { id: "else", order_id: "RTN-2-1", status: "in_transit", customer_name: "Ali", is_return: true } },
            ],
        },
    }),
    useReceiveAfterSaleItem: () => ({ mutate: vi.fn() }),
    useUndoReceiveAfterSaleItem: () => ({ mutateAsync: vi.fn() }),
}));

const scan = (over: Partial<ScannedReturn>, order: Partial<Order>): ScannedReturn => ({
    key: "k1", orderId: "4261212014", result: "needs_action", ts: 1,
    order: { id: "row-uuid", order_id: "4261212014", customer_name: "Zaid", phone: "0770", status: "in_transit", price: 1, items: [], ...order } as unknown as Order,
    ...over,
});

const render = (ui: ReactElement) =>
    rtlRender(<QueryClientProvider client={new QueryClient()}><LanguageProvider>{ui}</LanguageProvider></QueryClientProvider>);

beforeEach(() => { H.items = []; H.selectedKey = null; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const pickReason = () => {
    const pickers = screen.getAllByTestId("return-reason-picker");
    fireEvent.click(pickers[pickers.length - 1]);
    fireEvent.click(screen.getByRole("option", { name: "رفض العميل" }));
};

describe("ReturnsCockpitModal", () => {
    it("undoes by the order's row id, and frees the scan by its scanned number", async () => {
        H.items = [scan({}, {})];
        H.selectedKey = "k1";
        render(<ReturnsCockpitModal open onClose={vi.fn()} />);
        pickReason();
        fireEvent.click(screen.getByRole("button", { name: /confirm|أكّد|تأكيد|ثبّت/i }));
        expect(H.process.mock.calls[0][0]).toMatchObject({ orderId: "row-uuid" });
        act(() => H.process.mock.calls[0][1].onSuccess());

        fireEvent.click(await screen.findByRole("button", { name: /^\s*(undo|تراجع)/i }));
        await waitFor(() => expect(H.undo).toHaveBeenCalledWith("row-uuid", expect.anything()));
        act(() => H.undo.mock.calls[0][1].onSuccess());
        expect(H.markUnprocessed).toHaveBeenCalledWith("4261212014");
    });

    it("opens a refund label's own after-sale lines instead of the parcel panel", () => {
        H.items = [scan({ orderId: "RTN-1-1", result: "after_sale" }, { id: "rtn-uuid", order_id: "RTN-1-1", is_return: true })];
        H.selectedKey = "k1";
        render(<ReturnsCockpitModal open onClose={vi.fn()} />);
        expect(screen.getByTestId("after-sale-scan")).toBeTruthy();
        expect(screen.getByText(/Body mist/)).toBeTruthy();
        expect(screen.queryByText(/Other order's piece/)).toBeNull();
        expect(screen.queryByTestId("return-line")).toBeNull();
    });

    it("says so when a scanned replacement has no piece waiting", () => {
        H.items = [scan({ orderId: "RPL-9-1", result: "after_sale" }, { id: "rpl-uuid", order_id: "RPL-9-1", is_replacement: true })];
        H.selectedKey = "k1";
        render(<ReturnsCockpitModal open onClose={vi.fn()} />);
        expect(screen.getByText(/No piece is waiting|ماكو قطعة تنتظر/)).toBeTruthy();
    });
});
