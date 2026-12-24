import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Order } from "@/types/order";

const findWindow = vi.fn();
const findRefundsPaidBetween = vi.fn();
const findOpenReturns = vi.fn();
const findOnTheRoad = vi.fn();
const findConfirmedForFinances = vi.fn();
const rpc = vi.fn();

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "tenant-1" }) }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock("@/lib/repositories/order-repository", () => ({
    orderRepository: {
        findWindow: (...a: unknown[]) => findWindow(...a),
        findRefundsPaidBetween: (...a: unknown[]) => findRefundsPaidBetween(...a),
        findOpenReturns: (...a: unknown[]) => findOpenReturns(...a),
        findOnTheRoad: (...a: unknown[]) => findOnTheRoad(...a),
        findConfirmedForFinances: (...a: unknown[]) => findConfirmedForFinances(...a),
    },
}));

import { useFinanceOrders, useOnTheRoadOrders, withOnTheRoad } from "./use-finance-orders";

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);

describe("useFinanceOrders", () => {
    beforeEach(() => {
        findWindow.mockReset();
        findRefundsPaidBetween.mockReset();
        findRefundsPaidBetween.mockResolvedValue([]);
        findOpenReturns.mockReset();
        findOpenReturns.mockResolvedValue([]);
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-31T09:00:00.000Z"));
    });

    it("reads the picked period from the server, not from the orders page window", async () => {
        const rows = [{ id: "a" }] as Order[];
        findWindow.mockResolvedValue(rows);
        const { result } = renderHook(
            () => useFinanceOrders({ start: new Date("2026-10-01T00:00:00.000Z"), end: new Date("2026-10-31T20:00:00.000Z") }),
            { wrapper },
        );
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(result.current.orders).toEqual(rows);
        const window = findWindow.mock.calls[0][1];
        expect(window.fromDay).toBe("2026-10-01");
        expect(window.toDay).toBe("2026-10-31");
        // Finances never shows customer risk: skip the trust join.
        expect(findWindow.mock.calls[0][2]).toEqual({ withRisk: false });
    });

    it("always covers the cash tab's last 30 days and the compare period", async () => {
        findWindow.mockResolvedValue([]);
        const { result } = renderHook(
            () => useFinanceOrders({
                start: new Date("2026-10-30T00:00:00.000Z"),
                end: new Date("2026-10-30T20:00:00.000Z"),
                compareStart: new Date("2026-09-01T00:00:00.000Z"),
            }),
            { wrapper },
        );
        await waitFor(() => expect(result.current.loading).toBe(false));

        const window = findWindow.mock.calls[0][1];
        expect(window.fromDay).toBe("2026-09-01");
        expect(window.toDay).toBe("2026-10-31");
    });

    it("adds refunds paid in the range that were created before it, once each", async () => {
        findWindow.mockResolvedValue([{ id: "a" }, { id: "r-new" }] as Order[]);
        findRefundsPaidBetween.mockResolvedValue([{ id: "r-old" }, { id: "r-new" }] as Order[]);
        const { result } = renderHook(
            () => useFinanceOrders({ start: new Date("2026-10-01T00:00:00.000Z"), end: new Date("2026-10-31T20:00:00.000Z") }),
            { wrapper },
        );
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(result.current.orders.map((o) => o.id)).toEqual(["a", "r-new", "r-old"]);
        expect(findRefundsPaidBetween.mock.calls[0]).toEqual(["tenant-1", "2026-10-01", "2026-10-31"]);
    });
});

describe("useOnTheRoadOrders", () => {
    beforeEach(() => {
        rpc.mockReset();
        findOnTheRoad.mockReset();
        findConfirmedForFinances.mockReset();
        findConfirmedForFinances.mockResolvedValue([]);
    });

    it("takes the parcels on the road from get_cash_on_the_road and reads only their rows, with every confirmed order", async () => {
        rpc.mockResolvedValue({
            data: {
                in_transit: { count: 2, amount: 40000 },
                stuck: { count: 1, amount: 0 },
                parcels: [
                    { id: "out", amount: 40000, since: "2026-10-29T09:00:00+00:00" },
                    { id: "prepaid", amount: 0, since: "2026-10-01T09:00:00+00:00" },
                ],
                prime_held: { parcels: 2, collected: 80000, fee: 10000 },
            },
            error: null,
        });
        const rows = [{ id: "out", status: "in_transit" }, { id: "prepaid", status: "in_transit" }] as Order[];
        const confirmed = [{ id: "waiting", status: "confirmed" }] as Order[];
        findOnTheRoad.mockResolvedValue(rows);
        findConfirmedForFinances.mockResolvedValue(confirmed);
        const { result } = renderHook(() => useOnTheRoadOrders(), { wrapper });
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(rpc).toHaveBeenCalledWith("get_cash_on_the_road", { _tenant_id: "tenant-1" });
        expect(findOnTheRoad).toHaveBeenCalledWith("tenant-1", ["out", "prepaid"]);
        expect(findConfirmedForFinances).toHaveBeenCalledWith("tenant-1");
        expect(result.current.orders).toEqual([...rows, ...confirmed]);
        expect(result.current.primeHeld).toEqual({ parcels: 2, collected: 80000, fee: 10000 });
        expect(result.current.parcels.get("prepaid")).toEqual({ id: "prepaid", amount: 0, since: "2026-10-01T09:00:00+00:00" });
        expect(result.current.error).toBeNull();
    });

    it("fails the read when the database refuses it, instead of showing an empty road", async () => {
        rpc.mockResolvedValue({ data: null, error: new Error("not allowed to read this shop's finances") });
        const { result } = renderHook(() => useOnTheRoadOrders(), { wrapper });
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(result.current.error).toBe("not allowed to read this shop's finances");
        expect(findOnTheRoad).not.toHaveBeenCalled();
    });
});

describe("withOnTheRoad", () => {
    const row = (id: string, status: string, price = 1000) => ({ id, status, price }) as unknown as Order;

    it("takes the parcels on the road from the whole shop, not only the period's", () => {
        const period = [row("delivered", "delivered"), row("open-in-period", "in_transit"), row("refused", "rejected")];
        // A parcel out for 40 days is outside a 7-day period but still on the road.
        const road = [row("open-in-period", "in_transit"), row("out-40-days", "in_transit", 5000)];
        expect(withOnTheRoad(period, road).map((o) => o.id)).toEqual(["delivered", "refused", "open-in-period", "out-40-days"]);
    });

    it("drops a period row in transit that is not on the road (Prime delivered it, or a courier paid it)", () => {
        expect(withOnTheRoad([row("x", "in_transit")], []).map((o) => o.id)).toEqual([]);
    });

    it("takes the confirmed orders from the whole shop too: one confirmed 40 days ago still waits under a 7-day period (#1653)", () => {
        const period = [row("delivered", "delivered"), row("confirmed-in-period", "confirmed")];
        const shop = [row("confirmed-in-period", "confirmed"), row("confirmed-40-days", "confirmed", 25000)];
        expect(withOnTheRoad(period, shop).map((o) => o.id)).toEqual(["delivered", "confirmed-in-period", "confirmed-40-days"]);
    });

    it("drops a period row still read as confirmed that the shop no longer holds as confirmed (it shipped since)", () => {
        expect(withOnTheRoad([row("x", "confirmed")], [row("x", "in_transit")]).map((o) => o.status)).toEqual(["in_transit"]);
    });

    it("keeps the period's settled copy when the road was read before the order settled", () => {
        expect(withOnTheRoad([row("x", "delivered")], [row("x", "in_transit")]).map((o) => o.status)).toEqual(["delivered"]);
    });
});
