import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render as rtlRender, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { AfterSaleIntakePanel } from "./after-sale-intake-panel";

const mutate = vi.fn();
const undo = vi.fn();
const success = vi.fn();
const error = vi.fn();
const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000 - 60_000).toISOString();

const waiting = [
    { id: "late", name: "Old perfume", variant_name: null, qty: 1, amount: 15000, created_at: daysAgo(12),
      child: { id: "c1", order_id: "RPL-3951-1", status: "delivered", customer_name: "Zaid", is_return: false } },
    { id: "fresh", name: "Body mist", variant_name: "100ml", qty: 2, amount: 9000, created_at: daysAgo(2),
      child: { id: "c2", order_id: "RTN-3960-1", status: "in_transit", customer_name: "Noor", is_return: true } },
];
const taken = (n: number) => ({
    id: `t${n}`, name: `Taken ${n}`, variant_name: null, qty: 1, condition: "sealed", settled_at: daysAgo(n), received_by: "Karrar",
    child: { id: "c9", order_id: "RTN-3900-1", customer_name: "Sara", is_return: true },
});
let data: { overdueDays: number; items: unknown[]; takenIn: unknown[] };

vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (s: string) => s }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: (...a: unknown[]) => success(...a), error: (...a: unknown[]) => error(...a) } }));
vi.mock("@/hooks/use-after-sale-intake", () => ({
    useAfterSaleIntake: () => ({ isLoading: false, error: null, data }),
    useReceiveAfterSaleItem: () => ({ mutate }),
    useUndoReceiveAfterSaleItem: () => ({ mutateAsync: undo }),
}));

const render = (ui: ReactElement) => rtlRender(ui, { wrapper: LanguageProvider });
beforeEach(() => { data = { overdueDays: 10, items: waiting, takenIn: [] }; undo.mockResolvedValue(undefined); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("AfterSaleIntakePanel", () => {
    it("puts items past the overdue limit in their own group", () => {
        render(<AfterSaleIntakePanel />);
        const overdue = screen.getByRole("heading", { name: /overdue|متأخرة/i }).nextElementSibling as HTMLElement;
        expect(within(overdue).getByText(/Old perfume/)).toBeTruthy();
        expect(within(overdue).queryByText(/Body mist/)).toBeNull();
    });

    it("records the condition picked for an item", () => {
        render(<AfterSaleIntakePanel />);
        const row = screen.getByText(/Body mist/).closest("li") as HTMLElement;
        fireEvent.click(within(row).getByRole("button", { name: /damaged|تالف/i }));
        expect(mutate).toHaveBeenCalledWith({ itemId: "fresh", condition: "damaged" }, expect.anything());
    });

    it("opens the replacement or refund order from its number", () => {
        const onOpenOrder = vi.fn();
        render(<AfterSaleIntakePanel onOpenOrder={onOpenOrder} />);
        fireEvent.click(screen.getByRole("button", { name: /RPL-3951-1/ }));
        expect(onOpenOrder).toHaveBeenCalledWith("c1");
    });

    it("gives the tap just made an undo in its message, even after the panel closed", async () => {
        const onAllReceived = vi.fn();
        const { unmount } = render(<AfterSaleIntakePanel orderId="c2" onAllReceived={onAllReceived} />);
        fireEvent.click(screen.getByRole("button", { name: /damaged|تالف/i }));
        mutate.mock.calls[0]?.[1].onSuccess({ success: true, counted: true });
        expect(onAllReceived).toHaveBeenCalled();
        unmount();
        const message = success.mock.calls[0]?.[1];
        expect(message.description).toContain("RTN-3960-1");
        message.action.onClick();
        expect(undo).toHaveBeenCalledWith({ itemId: "fresh" });
        await waitFor(() => expect(success).toHaveBeenCalledTimes(2));
    });

    it("says when a piece was not added to the stock, its size being gone", () => {
        render(<AfterSaleIntakePanel orderId="c2" />);
        fireEvent.click(screen.getByRole("button", { name: /sealed|مغلق/i }));
        mutate.mock.calls[0]?.[1].onSuccess({ success: true, counted: false });
        expect(success).toHaveBeenCalledWith(expect.stringMatching(/not added to stock|ما انحسب بالمخزون/), expect.anything());
    });

    it("keeps the pieces taken in lately, each with where it went and its undo", async () => {
        data.takenIn = [1, 2, 3, 4, 5, 6].map(taken);
        render(<AfterSaleIntakePanel />);
        const list = screen.getByRole("heading", { name: /taken in|استلمتها/i }).nextElementSibling as HTMLElement;
        expect(within(list).getAllByRole("listitem")).toHaveLength(5);
        fireEvent.click(screen.getByRole("button", { name: /show all|شوف الكل/i }));
        const row = within(list).getByText(/Taken 6/).closest("li") as HTMLElement;
        expect(within(row).getByText(/Karrar/)).toBeTruthy();
        expect(within(row).getByText(/^(sealed|مغلق)$/i)).toBeTruthy();
        fireEvent.click(within(row).getByRole("button", { name: /undo|تراجع/i }));
        expect(undo).toHaveBeenCalledWith({ itemId: "t6" });
        // The shelf may have been counted since: the undo says to look again.
        await waitFor(() => expect(success).toHaveBeenCalledWith(expect.any(String), { description: expect.stringMatching(/counted the shelf|عدّيت الرف/) }));
    });

    it("says when an undo did not go through", async () => {
        data.takenIn = [taken(1)];
        undo.mockRejectedValue(new Error("this line is not received"));
        render(<AfterSaleIntakePanel />);
        fireEvent.click(screen.getByRole("button", { name: /undo|تراجع/i }));
        await waitFor(() => expect(error).toHaveBeenCalledWith(expect.any(String), "this line is not received"));
        expect(success).not.toHaveBeenCalled();
    });

    it("still offers the undo when nothing waits any more", () => {
        data = { overdueDays: 10, items: [], takenIn: [taken(1)] };
        render(<AfterSaleIntakePanel />);
        expect(screen.getByText(/nothing is on its way back|ماكو شي جاي/i)).toBeTruthy();
        expect(screen.getByRole("button", { name: /undo|تراجع/i })).toBeTruthy();
    });

    it("shows only the scanned order's own pieces", () => {
        data.takenIn = [taken(1)];
        render(<AfterSaleIntakePanel orderId="c2" />);
        expect(screen.queryByText(/Taken 1/)).toBeNull();
    });
});
