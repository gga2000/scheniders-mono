// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { RefundOrderRow } from "@/hooks/use-refund-analytics";

const h = vi.hoisted(() => ({ write: vi.fn(), error: vi.fn(), can: true }));
// No OrdersProvider here on purpose: the Finances page does not mount one.
vi.mock("@/hooks/use-orders-query", () => ({ useUpdateOrderMutation: () => ({ mutateAsync: h.write }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: h.error } }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => h.can }) }));
vi.mock("@/hooks/use-language", () => ({ useTextDir: () => "rtl", useLanguage: () => ({ language: "ar", t: (k: string) => k }) }));
vi.mock("@/hooks/use-order-reasons", () => ({ useOrderReasons: () => ({ reasons: [{ id: "r1", label_ar: "مكسور" }] }) }));
vi.mock("@/components/returns/return-reason-picker", () => ({
    ReturnReasonPicker: ({ onChange, options }: { onChange: (label: string) => void; options: string[] }) => <button onClick={() => onChange(options[0])}>pick</button>,
}));

import { MissingReasons } from "./missing-reasons";

const ROW = { id: "o1", order_id: "1", customer_name: "زبون", price: 1000 } as RefundOrderRow;
const client = new QueryClient();
const show = () => render(<QueryClientProvider client={client}><MissingReasons rows={[ROW]} /></QueryClientProvider>);

beforeEach(() => {
    h.can = true;
    h.write.mockReset().mockResolvedValue({});
    h.error.mockReset();
});
afterEach(cleanup);

it("saves the picked reason on its order and reads the page again", async () => {
    const reread = vi.spyOn(client, "invalidateQueries");
    show();
    fireEvent.click(screen.getByText("fin.ret.missing.write"));
    await act(async () => { fireEvent.click(screen.getByText("pick")); });
    expect(h.write).toHaveBeenCalledWith({ orderId: "o1", updates: { rejection_reason: "مكسور", reason_id: "r1" } });
    expect(reread).toHaveBeenCalledWith({ queryKey: ["finance-orders"] });
});

it("says so when the save fails, and the row stays", async () => {
    h.write.mockRejectedValue(new Error("CONFLICT_DETECTED"));
    show();
    fireEvent.click(screen.getByText("fin.ret.missing.write"));
    await act(async () => { fireEvent.click(screen.getByText("pick")); });
    expect(h.error).toHaveBeenCalledOnce();
    expect(screen.getByText("زبون")).toBeTruthy();
});

it("offers no writing to a member who may not edit orders", () => {
    h.can = false;
    show();
    expect(screen.queryByText("fin.ret.missing.write")).toBeNull();
});
