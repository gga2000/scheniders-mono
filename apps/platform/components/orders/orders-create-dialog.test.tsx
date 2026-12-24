import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/providers/orders-provider", () => ({
    useOrdersContext: () => ({ createOrder: vi.fn(), checkOrderIdExists: vi.fn(), getBlacklistEntry: vi.fn() }),
}));
vi.mock("@/components/orders/create-order-modal", () => ({ CreateOrderModal: () => null }));

import { OrdersCreateDialog } from "./orders-create-dialog";
import { useOrderStore } from "@/store/use-order-store";

afterEach(cleanup);

describe("OrdersCreateDialog", () => {
    it("closes the New order dialog when the orders pages are left, so it does not reopen on the next visit", () => {
        const view = render(<QueryClientProvider client={new QueryClient()}><OrdersCreateDialog /></QueryClientProvider>);
        useOrderStore.getState().setIsCreateModalOpen(true);

        view.unmount();

        expect(useOrderStore.getState().isCreateModalOpen).toBe(false);
    });
});
