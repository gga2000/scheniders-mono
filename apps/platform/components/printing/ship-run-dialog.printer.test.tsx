// @vitest-environment jsdom
import { useImperativeHandle, type Ref } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/lib/supabase";
import type { PrinterEnd } from "./label-printer/printer-scene";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
let still = false;
vi.mock("@/components/orders/flight/card-on-page", () => ({ isStill: () => still }));
let labelsAreDown = () => {};
vi.mock("./label-printer/label-printer", () => {
    function Scene({ ref }: { ref: Ref<PrinterEnd> }) {
        useImperativeHandle(ref, () => ({ end: () => new Promise<void>((resolve) => (labelsAreDown = resolve)) }));
        return <div data-testid="printer" />;
    }
    return { LabelPrinter: ({ ref, printing }: { ref: Ref<PrinterEnd>; printing: boolean }) => printing && <Scene ref={ref} /> };
});

import { ShipRunDialog } from "./ship-run-dialog";

const ORDER = { id: "1", order_id: "1261129002", customer_name: "x", phone: "07700000002", city: "Baghdad", address_details: "Karrada", items: [], price: 35000, status: "confirmed" } as unknown as Order;

/** Opens the window and presses ship; `goesOut` ends the run. */
async function ship() {
    let goesOut: (shipped: boolean) => void = () => {};
    const onShipped = vi.fn();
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
            primeLinked={false}
            withPrime
            onShip={() => new Promise<boolean>((resolve) => (goesOut = resolve))}
            onShipped={onShipped}
        />,
    );
    // The printer downloads once the window is open.
    await act(() => vi.dynamicImportSettled());
    const button = screen.getByRole<HTMLButtonElement>("button", { name: "printing.shipConfirm" });
    fireEvent.click(button);
    return { button, onShipped, goesOut: (shipped: boolean) => act(async () => goesOut(shipped)) };
}

beforeEach(() => {
    still = false;
});
afterEach(cleanup);

describe("the ship window while its run goes out", () => {
    it("is covered by the printer until the last label is down", async () => {
        const { button, onShipped, goesOut } = await ship();
        expect(screen.getByTestId("printer")).toBeTruthy();
        expect(button.disabled).toBe(true);

        await goesOut(true);
        expect(onShipped).not.toHaveBeenCalled();
        await act(async () => labelsAreDown());
        expect(onShipped).toHaveBeenCalledTimes(1);
        // The picture stays while the window closes: under it the run is already gone.
        expect(screen.getByTestId("printer")).toBeTruthy();
    });

    it("comes back as it was when the run goes wrong", async () => {
        const { button, onShipped, goesOut } = await ship();
        await goesOut(false);
        expect(screen.queryByTestId("printer")).toBeNull();
        expect(button.disabled).toBe(false);
        expect(onShipped).not.toHaveBeenCalled();
    });

    it("closes as soon as the run is out when motion is off", async () => {
        still = true;
        const { onShipped, goesOut } = await ship();
        expect(screen.queryByTestId("printer")).toBeNull();
        await goesOut(true);
        expect(onShipped).toHaveBeenCalledTimes(1);
    });
});
