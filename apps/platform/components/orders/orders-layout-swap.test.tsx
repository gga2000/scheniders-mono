import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect, type ReactNode } from "react";

const H = vi.hoisted(() => ({ isMobile: false, pathname: "/orders", mounts: 0, unmounts: 0 }));

vi.mock("@/hooks/use-viewport", () => ({ useViewport: () => ({ isMobile: H.isMobile }) }));
vi.mock("next/navigation", () => ({ usePathname: () => H.pathname }));
vi.mock("@/components/providers/orders-provider", () => ({ OrdersProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/orders/order-search-param-sync", () => ({ OrderSearchParamSync: () => null }));
vi.mock("@/components/mobile/orders/MobileOrdersPage", () => ({ MobileOrdersPage: () => <div>phone page</div> }));
vi.mock("@/components/orders/orders-create-dialog", () => ({
    OrdersCreateDialog: function Dialog() {
        useEffect(() => {
            H.mounts += 1;
            return () => { H.unmounts += 1; };
        }, []);
        return null;
    },
}));

import OrdersLayout from "@/app/orders/layout";

afterEach(cleanup);
beforeEach(() => {
    H.isMobile = false;
    H.pathname = "/orders";
    H.mounts = 0;
    H.unmounts = 0;
});

const page = <div>wide page</div>;

/**
 * Ali 5 Dec 2026 (tablet): the New order dialog closed by itself and took the
 * typed order with it. Below 768 px the orders layout shows the phone page,
 * and the dialog lived inside the wide page, so a window crossing 768 px
 * (iPad Split View, a narrower window) unmounted it. It now sits in the
 * layout, above the swap.
 */
describe("orders layout", () => {
    it("keeps the New order dialog mounted when the window crosses 768 px", () => {
        const view = render(<OrdersLayout>{page}</OrdersLayout>);
        expect(H.mounts).toBe(1);

        H.isMobile = true;
        act(() => view.rerender(<OrdersLayout>{page}</OrdersLayout>));
        H.isMobile = false;
        act(() => view.rerender(<OrdersLayout>{page}</OrdersLayout>));

        expect(H.mounts).toBe(1);
        expect(H.unmounts).toBe(0);
        expect(view.getByText("wide page")).toBeTruthy();
    });

    it("drops the dialog when the orders list is left", () => {
        const view = render(<OrdersLayout>{page}</OrdersLayout>);
        H.pathname = "/orders/trash";
        act(() => view.rerender(<OrdersLayout>{page}</OrdersLayout>));
        expect(H.unmounts).toBe(1);

        view.unmount();
        expect(H.unmounts).toBe(1);
    });
});
