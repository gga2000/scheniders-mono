import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TillRefundResult } from "@/app/actions/till";
import type { TillHistorySale, TillRefundRule } from "@/hooks/use-till";
import type { RefundableLine } from "@/lib/refunds/refund-math";

const H = vi.hoisted(() => ({
    mutate: vi.fn(),
    toast: vi.fn(),
    lines: [] as unknown[],
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${Object.values(vars).join(" ")}` : key), language: "en" }),
}));
vi.mock("@/hooks/use-refund-sheet-data", () => ({
    useRefundSheetData: () => ({ data: { lines: H.lines }, isSuccess: true, isPending: false, isError: false }),
}));
vi.mock("@/hooks/use-till", () => ({ useTillRefund: () => ({ mutate: H.mutate, isPending: false }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: H.toast }));
vi.mock("./till-manager-dialog", () => ({
    TillManagerDialog: ({ maxOff, purpose, onApproved }: { maxOff: number; purpose: string; onApproved: (ok: { id: string; managerName: string }) => void }) => (
        <button type="button" onClick={() => onApproved({ id: "ok-1", managerName: "Owner" })}>{`pin ${purpose} ${maxOff}`}</button>
    ),
}));

import { TillRefundDialog } from "./till-refund-dialog";

const line = (index: number, name: string, quantity: number, paid: number, refundedQuantity = 0, refundedAmount = 0): RefundableLine => ({
    index, name, quantity, paid, refundedQuantity, refundedAmount, remainingQuantity: quantity - refundedQuantity,
});

const sale: TillHistorySale = {
    id: "sale-1",
    order_id: "4261225001",
    created_at: new Date().toISOString(),
    total: 40000,
    is_return: false,
    discount: 5000,
    customer_name: null,
    phone: null,
    items: [],
    cashier: "Noor",
    payments: [{ method: "cash", amount: 40000, tendered: 40000 }],
};

const ALONE: TillRefundRule = { can_refund: true, is_manager: false, pin_always: false, return_days: 7 };
const WITH_PIN: TillRefundRule = { ...ALONE, pin_always: true };

const onLocked = vi.fn();
const onClose = vi.fn();

function open(rule: TillRefundRule) {
    render(<TillRefundDialog sessionId="till-1" sale={sale} rule={rule} managers={[]} onLocked={onLocked} onClose={onClose} />);
}

/** What the till sent, and the answer the server gives to it. */
function sent(call = 0) {
    const [input, handlers] = H.mutate.mock.calls[call] as [Record<string, unknown>, { onSuccess: (r: TillRefundResult) => void }];
    return { input, answer: (r: TillRefundResult) => act(() => handlers.onSuccess(r)) };
}

beforeEach(() => {
    H.mutate.mockReset();
    H.toast.mockReset();
    onLocked.mockReset();
    onClose.mockReset();
    // One Oud paid 22,222, two Musk paid 17,778, one of them already back.
    H.lines = [line(0, "Oud", 1, 22222), line(1, "Musk", 2, 17778, 1, 8889)];
});
afterEach(cleanup);

describe("the till's refund window", () => {
    it("gives nothing back before pieces and their condition are picked", () => {
        open(ALONE);
        const give = screen.getByRole("button", { name: /till\.refund\.give/ });
        expect(give).toHaveProperty("disabled", true);
        fireEvent.click(screen.getByLabelText("till.refund.more Oud"));
        expect(give).toHaveProperty("disabled", true);
        fireEvent.click(screen.getByText("till.refund.condition.sealed"));
        expect(give).toHaveProperty("disabled", false);
        expect(give.textContent).toBe("till.refund.give 22,222");
    });

    it("never takes back more of a line than is left of it", () => {
        open(ALONE);
        fireEvent.click(screen.getByLabelText("till.refund.more Musk"));
        expect(screen.getByLabelText("till.refund.more Musk")).toHaveProperty("disabled", true);
        fireEvent.click(screen.getByText("till.refund.condition.opened_usable"));
        // The last Musk gets what is left of its line, not half of it again.
        expect(screen.getByRole("button", { name: /till\.refund\.give/ }).textContent).toBe("till.refund.give 8,889");
    });

    it("a cashier who may refund alone sends the pieces with what the list showed", () => {
        open(ALONE);
        fireEvent.click(screen.getByLabelText("till.refund.more Oud"));
        fireEvent.click(screen.getByLabelText("till.refund.more Musk"));
        fireEvent.click(screen.getByText("till.refund.condition.damaged"));
        fireEvent.click(screen.getByRole("button", { name: /till\.refund\.give/ }));
        expect(sent().input).toEqual({
            sessionId: "till-1",
            orderId: "sale-1",
            lines: [{ index: 0, quantity: 1 }, { index: 1, quantity: 1 }],
            left: [1, 1],
            condition: "damaged",
            reason: null,
            approvalId: null,
        });
        sent().answer({ success: true, orderNumber: "RTN-1-1", amount: 31111 });
        expect(H.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "till.refund.saved 31,111", variant: "success" }));
        expect(onClose).toHaveBeenCalledOnce();
    });

    it("asks for a manager's PIN first when the shop's rule says so", () => {
        open(WITH_PIN);
        expect(screen.getByText("till.refund.needsPin")).toBeTruthy();
        fireEvent.click(screen.getByLabelText("till.refund.more Oud"));
        fireEvent.click(screen.getByText("till.refund.condition.sealed"));
        fireEvent.click(screen.getByRole("button", { name: /till\.refund\.giveWithPin/ }));
        expect(H.mutate).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText("pin refund 22222"));
        expect(sent().input).toMatchObject({ approvalId: "ok-1", lines: [{ index: 0, quantity: 1 }] });
    });

    it("follows the server when it asks for a PIN the till did not expect, for the amount the server priced", () => {
        open(ALONE);
        fireEvent.click(screen.getByLabelText("till.refund.more Oud"));
        fireEvent.click(screen.getByText("till.refund.condition.sealed"));
        fireEvent.click(screen.getByRole("button", { name: /till\.refund\.give/ }));
        sent().answer({ success: false, error: "needs_manager", amount: 22500 });
        expect(H.toast).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText("pin refund 22500"));
        expect(sent(1).input).toMatchObject({ approvalId: "ok-1", lines: [{ index: 0, quantity: 1 }], left: [1] });
    });

    it("sends a till that locked itself back to the PIN screen, and words every other refusal", () => {
        open(ALONE);
        fireEvent.click(screen.getByLabelText("till.refund.more Oud"));
        fireEvent.click(screen.getByText("till.refund.condition.sealed"));
        fireEvent.click(screen.getByRole("button", { name: /till\.refund\.give/ }));
        sent().answer({ success: false, error: "too_many" });
        expect(H.toast).toHaveBeenCalledWith({ title: "till.refund.error.too_many", variant: "error" });
        expect(onLocked).not.toHaveBeenCalled();
        sent().answer({ success: false, error: "locked" });
        expect(onLocked).toHaveBeenCalledOnce();
    });

    it("says so when every piece was already returned", () => {
        H.lines = [line(0, "Oud", 1, 22222, 1, 22222)];
        open(ALONE);
        expect(screen.getByText("till.refund.nothingLeft")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /till\.refund\.give/ })).toBeNull();
    });
});
