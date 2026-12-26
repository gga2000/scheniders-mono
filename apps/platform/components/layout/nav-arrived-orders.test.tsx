// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useArrivedOrders } from "@/store/use-arrived-orders";
import { NavArrivedOrders } from "./nav-arrived-orders";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string, vars?: { count: number }) => `${key}:${vars?.count}` }) }));

afterEach(() => {
    cleanup();
    useArrivedOrders.setState({ count: 0 });
});

it("counts the orders that came in, and is not there when there are none", () => {
    render(<NavArrivedOrders collapsed />);
    expect(screen.queryByTestId("nav-arrived-orders")).toBeNull();
    act(() => useArrivedOrders.getState().add(2));
    act(() => useArrivedOrders.getState().add(1));
    expect(screen.getByTestId("nav-arrived-orders").textContent).toBe("3orders.arrival.count:3");
    act(() => useArrivedOrders.getState().add(200));
    expect(screen.getByTestId("nav-arrived-orders").textContent).toContain("99+");
    act(() => useArrivedOrders.getState().seen());
    expect(screen.queryByTestId("nav-arrived-orders")).toBeNull();
});
