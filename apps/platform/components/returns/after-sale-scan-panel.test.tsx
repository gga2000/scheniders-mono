// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Order } from "@/types/order";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("./after-sale-intake-panel", () => ({ AfterSaleIntakePanel: () => <p>piece lines</p> }));

import { AfterSaleScanPanel } from "./after-sale-scan-panel";

const order = (over: Partial<Order>) => ({ id: "o", order_id: "RPL-4898-1", customer_name: "نور", status: "in_transit", is_replacement: true, ...over }) as Order;
const show = (over: Partial<Order>, shared = false) =>
    render(<AfterSaleScanPanel order={order(over)} shared={shared} refused={<p>parcel panel</p>} onAllReceived={vi.fn()} onSkip={vi.fn()} />);

afterEach(cleanup);

describe("AfterSaleScanPanel", () => {
    it("lets a swap still on the road be taken in whole, refused", () => {
        show({});
        expect(screen.getByText("piece lines")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "intake.afterSale.refused" }));
        expect(screen.getByText("parcel panel")).toBeTruthy();
        expect(screen.queryByText("piece lines")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "intake.afterSale.oldPiece" }));
        expect(screen.getByText("piece lines")).toBeTruthy();
    });

    it("does not offer it for a delivered swap or a refund", () => {
        show({ status: "delivered" });
        show({ is_replacement: false, is_return: true });
        expect(screen.queryByRole("button", { name: "intake.afterSale.refused" })).toBeNull();
    });

    it("says when the number is on another open order too", () => {
        show({}, true);
        expect(screen.getByRole("status").textContent).toBe("intake.afterSale.shared");
    });
});
