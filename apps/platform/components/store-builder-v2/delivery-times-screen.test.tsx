/// <reference types="vitest/globals" />

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { StoreCommerceConfig, StoreConfigV2 } from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { DeliveryTimesScreen } from "./delivery-times-screen";

// Friday 25 December 2026, noon in Baghdad.
beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-25T09:00:00Z"), toFake: ["Date"] }));
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

/** The screen on a store that keeps what it writes, as the editor does. */
function show(commerce?: StoreCommerceConfig): () => StoreCommerceConfig | undefined {
    let latest = commerce;
    function Live() {
        const [config, setStored] = useState({ schema_version: 2, commerce } as unknown as StoreConfigV2);
        const setConfig = (update: (c: StoreConfigV2) => StoreConfigV2): void => {
            const next = update(config);
            latest = next.commerce;
            setStored(next);
        };
        return <DeliveryTimesScreen builder={{ config, setConfig } as unknown as UseStoreBuilderV2Return} onClose={() => {}} />;
    }
    render(<Live />);
    return () => latest;
}
const press = (id: string): void => void fireEvent.click(screen.getByTestId(id));

describe("how long delivery takes", () => {
    it("promises nothing until the merchant says 24 hours, then lets each shop change it", () => {
        const commerce = show();
        expect(screen.queryByTestId("delivery-time-line")).toBeNull();
        press("delivery-time-start");
        expect(commerce()?.delivery_promise).toEqual({ baghdad_hours: 24, provinces_hours: 24 });
        press("time-rest-48");
        expect(commerce()?.delivery_promise).toEqual({ baghdad_hours: 24, provinces_hours: 48 });
        expect(screen.getByTestId("delivery-time-line").textContent).toContain("2 days");
    });

    it("gives one governorate its own time and takes it back", () => {
        const commerce = show({ delivery_promise: { baghdad_hours: 24, provinces_hours: 48 } });
        press("time-differ-add");
        press("time-pick-BA");
        expect(commerce()?.delivery_promise?.by_governorate).toEqual({ BA: 72 });
        press("time-differ-BA-96");
        expect(commerce()?.delivery_promise?.by_governorate).toEqual({ BA: 96 });
        fireEvent.click(screen.getByRole("button", { name: "Remove Basra" }));
        expect(commerce()?.delivery_promise?.by_governorate).toBeUndefined();
    });

    it("says no time again, also where an old delivery rate still held one, and keeps the fees", () => {
        const commerce = show({ shipping: { default_rate: { fee_iqd: 5000, eta_hours: 48 }, rates: { BG: { fee_iqd: 3000, eta_hours: 24 } } } });
        press("delivery-time-clear");
        expect(commerce()).toEqual({ shipping: { default_rate: { fee_iqd: 5000 }, rates: { BG: { fee_iqd: 3000 } } } });
        expect(screen.getByTestId("delivery-time-start")).toBeTruthy();
    });
});

it("takes a governorate pressed on the map, for its own time and for a late road", () => {
    const commerce = show({ delivery_promise: { baghdad_hours: 24, provinces_hours: 24 } });
    const pressOnMap = (map: number, code: string): void => {
        const place = screen.getAllByTestId("delivery-map")[map].querySelector(`[data-code="${code}"]`);
        if (!place) throw new Error(`${code} is not on the map`);
        fireEvent.click(place);
    };
    pressOnMap(0, "BA");
    pressOnMap(0, "BG");
    expect(commerce()?.delivery_promise?.by_governorate).toEqual({ BA: 48 });
    press("road-notice-add");
    pressOnMap(1, "KE");
    pressOnMap(1, "NA");
    pressOnMap(1, "KE");
    expect(commerce()?.road_notices).toMatchObject([{ governorates: ["NA"] }]);
});

describe("road notice", () => {
    it("runs once it has a governorate, and shows what the shopper there reads", () => {
        const commerce = show({ delivery_promise: { baghdad_hours: 24, provinces_hours: 24 } });
        press("road-notice-add");
        expect(screen.getByTestId("road-notice").dataset.state).toBe("incomplete");
        press("road-gov-KE");
        fireEvent.change(screen.getByTestId("road-text"), { target: { value: "Because of the pilgrimage" } });
        expect(screen.getByTestId("road-notice").dataset.state).toBe("live");
        expect(commerce()?.road_notices).toMatchObject([{ governorates: ["KE"], delay_days: 2, until: "2026-12-28", enabled: true }]);
        const preview = screen.getByTestId("road-preview").textContent;
        expect(preview).toContain("Because of the pilgrimage");
        expect(preview).toMatch(/Monday.*Saturday/);
        press("road-day-2027-01-02");
        expect(commerce()?.road_notices).toMatchObject([{ until: "2027-01-02" }]);
    });

    it("waits for its first day, switches off, and has ended after its last", () => {
        show({ road_notices: [{ id: "a", governorates: ["KE"], delay_days: 1, until: "2026-12-30" }, { id: "b", governorates: ["NA"], delay_days: 1, until: "2026-12-20" }] });
        const states = (): (string | undefined)[] => screen.getAllByTestId("road-notice").map((n) => n.dataset.state);
        expect(states()).toEqual(["live", "ended"]);
        fireEvent.click(screen.getAllByTestId("road-notice-open")[0]);
        fireEvent.change(screen.getByTestId("road-from"), { target: { value: "2026-12-27" } });
        expect(states()[0]).toBe("scheduled");
        fireEvent.click(screen.getAllByTestId("road-notice-enabled")[0]);
        expect(states()[0]).toBe("off");
    });
});
