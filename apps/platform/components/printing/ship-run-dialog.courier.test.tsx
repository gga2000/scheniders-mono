/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Order } from "@/lib/supabase";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));

import { ShipRunDialog } from "./ship-run-dialog";
import { DispatchActionBar } from "./dispatch-action-bar";

afterEach(cleanup);

const ORDER = {
    id: "1",
    order_id: "1261129002",
    customer_name: "x",
    phone: "07700000002",
    city: "Baghdad",
    address_details: "Karrada",
    items: [{ name: "Bag", quantity: 1, price: 1 }],
    price: 35000,
    status: "confirmed",
} as Order;

function renderDialog(props: { primeLinked?: boolean; withPrime: boolean; onCourier?: (c: "prime" | "other") => void }) {
    render(
        <ShipRunDialog
            open
            onOpenChange={() => {}}
            orders={[ORDER]}
            groups={[]}
            heldBackCount={0}
            getDispatchTwin={() => undefined}
            onRemove={() => {}}
            shipping={false}
            primeLinked={props.primeLinked ?? false}
            withPrime={props.withPrime}
            courierChoice={props.onCourier ? { courier: props.withPrime ? "prime" : "other", onChange: props.onCourier } : undefined}
            onShip={async () => true}
            onShipped={() => {}}
        />,
    );
}

const primeFileStep = () => screen.queryByText(/\.xlsx$/);

describe("ShipRunDialog follows who delivers", () => {
    it("with Prime: the Prime file step and the link-Prime hint", () => {
        renderDialog({ withPrime: true });
        expect(screen.getByText("printing.shipTitle")).toBeTruthy();
        expect(primeFileStep()).toBeTruthy();
        expect(screen.getByText("printing.linkPrime")).toBeTruthy();
    });

    it("own driver or another company: the labels PDF alone, no Prime file or Prime link", () => {
        renderDialog({ withPrime: false });
        expect(screen.getByText("printing.shipButtonPdf")).toBeTruthy();
        expect(screen.getByText("printing.shipTitleOther")).toBeTruthy();
        expect(screen.getByText("printing.shipSubtitlePdf")).toBeTruthy();
        expect(primeFileStep()).toBeNull();
        expect(screen.queryByText("printing.linkPrime")).toBeNull();
        expect(screen.getByText("printing.shipStepsNotePdf")).toBeTruthy();
    });

    it("an admin can switch who delivers from the dialog, their own driver first", () => {
        const onCourier = vi.fn();
        renderDialog({ withPrime: false, onCourier });
        expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["printing.courierOther", "printing.courierPrime"]);
        expect(screen.getByTestId("ship-courier-other").getAttribute("aria-checked")).toBe("true");
        fireEvent.click(screen.getByTestId("ship-courier-prime"));
        expect(onCourier).toHaveBeenCalledWith("prime");
    });

    it("shows no picker when none is offered (staff, or Prime linked)", () => {
        renderDialog({ primeLinked: true, withPrime: true });
        expect(screen.queryByTestId("ship-courier-prime")).toBeNull();
    });
});

describe("DispatchActionBar ship button", () => {
    const renderBar = (primeLinked: boolean, withPrime: boolean) =>
        render(<DispatchActionBar selectedCount={2} shipping={false} primeLinked={primeLinked} withPrime={withPrime} onShip={() => {}} onPrint={() => {}} />);

    it("hands to the driver in a shop without Prime", () => {
        renderBar(false, false);
        expect(screen.getByText("printing.shipButtonPdf")).toBeTruthy();
    });

    it("keeps PDF + Prime file, and PDF + send to Prime when linked", () => {
        renderBar(false, true);
        expect(screen.getByText("printing.shipButton")).toBeTruthy();
        cleanup();
        renderBar(true, true);
        expect(screen.getByText("printing.shipButtonLinked")).toBeTruthy();
    });
});
