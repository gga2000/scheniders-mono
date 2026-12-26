import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Order } from "@/lib/supabase";
import { PrintLabelButton } from "./print-label-button";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));

afterEach(cleanup);

const order = (over: Partial<Order> = {}) => ({ id: "o1", status: "confirmed", print_count: 0, ...over }) as Order;

describe("PrintLabelButton", () => {
    it("is offered on confirmed orders only", () => {
        const { rerender } = render(<PrintLabelButton order={order()} onPrint={async () => {}} />);
        expect(screen.getByRole("button").textContent).toBe("orders.card.printLabel");
        for (const status of ["new", "contacted", "in_transit", "delivered", "cancelled"] as const) {
            rerender(<PrintLabelButton order={order({ status })} onPrint={async () => {}} />);
            expect(screen.queryByRole("button"), status).toBeNull();
        }
    });

    it("says that the label was printed, and still prints it again", () => {
        const onPrint = vi.fn(async () => {});
        render(<PrintLabelButton order={order({ print_count: 1 })} onPrint={onPrint} />);
        const button = screen.getByRole("button");
        expect(button.textContent).toBe("orders.card.labelPrinted");
        expect(button.title).toBe("orders.tip.printLabelAgain");
        fireEvent.click(button);
        expect(onPrint).toHaveBeenCalledTimes(1);
    });

    it("prints once however often it is pressed while it works, and does not open the order behind it", async () => {
        let done = () => {};
        const onPrint = vi.fn(() => new Promise<void>((resolve) => { done = resolve; }));
        const openOrder = vi.fn();
        render(<div onClick={openOrder}><PrintLabelButton order={order()} onPrint={onPrint} /></div>);
        const button = screen.getByRole("button") as HTMLButtonElement;
        fireEvent.click(button);
        expect(openOrder).not.toHaveBeenCalled();
        expect(button.disabled).toBe(true);
        fireEvent.click(button);
        expect(onPrint).toHaveBeenCalledTimes(1);
        await act(async () => done());
        expect(button.disabled).toBe(false);
    });
});
