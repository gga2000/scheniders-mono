import { create } from "zustand";

interface ArrivedOrders {
    /** New orders that came in since the orders page was last open in this tab. */
    count: number;
    add: (orders: number) => void;
    seen: () => void;
}

/** What the Orders button of the menu counts (components/layout/nav-arrived-orders.tsx). */
export const useArrivedOrders = create<ArrivedOrders>()((set) => ({
    count: 0,
    add: (orders) => set((state) => ({ count: state.count + orders })),
    seen: () => set((state) => (state.count === 0 ? state : { count: 0 })),
}));
