import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { OrderStatus } from "@/types/order";
import { UndoStatusButton } from "./undo-status-button";

const rows = vi.hoisted(() => ({ history: [] as { from_status: string | null }[], ledger: [] as { reason: string }[] }));
const undoReturn = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: (table: string) => {
            const builder = {
                select: () => builder, eq: () => builder, neq: () => builder, or: () => builder, order: () => builder,
                limit: async () => ({ data: table === "inventory_ledger" ? rows.ledger : rows.history, error: null }),
            };
            return builder;
        },
    },
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("@/hooks/use-process-return", () => ({ useUndoReturn: () => ({ mutateAsync: undoReturn }) }));

const press = (status: OrderStatus) => {
    const onStatusUpdate = vi.fn();
    render(<UndoStatusButton order={{ id: "o1", status, is_return: false }} onStatusUpdate={onStatusUpdate} />);
    fireEvent.click(screen.getByRole("button"));
    return onStatusUpdate;
};

describe("UndoStatusButton", () => {
    beforeEach(() => {
        cleanup();
        rows.history = [];
        rows.ledger = [];
        undoReturn.mockClear();
    });

    it("goes back to where the order was, not to a fixed status", async () => {
        rows.history = [{ from_status: "confirmed" }];
        const onStatusUpdate = press("rejected");
        await waitFor(() => expect(onStatusUpdate).toHaveBeenCalledWith("o1", "confirmed"));
        expect(undoReturn).not.toHaveBeenCalled();
    });

    it("uses the desk's own undo when the desk took the pieces in", async () => {
        rows.history = [{ from_status: "in_transit" }];
        rows.ledger = [{ reason: "return:write_off" }];
        const onStatusUpdate = press("rejected");
        await waitFor(() => expect(undoReturn).toHaveBeenCalledWith("o1"));
        expect(onStatusUpdate).not.toHaveBeenCalled();
    });

    it("an intake already undone is an ordinary status again", async () => {
        rows.history = [{ from_status: "in_transit" }];
        rows.ledger = [{ reason: "undo_return:return:write_off" }];
        const onStatusUpdate = press("rejected");
        await waitFor(() => expect(onStatusUpdate).toHaveBeenCalledWith("o1", "in_transit"));
    });

    it("is not offered on a waiting refund, where it would mark the customer as paid", () => {
        render(<UndoStatusButton order={{ id: "o1", status: "return_pending", is_return: true }} onStatusUpdate={() => {}} />);
        expect(screen.queryByRole("button")).toBeNull();
    });
});
