/// <reference types="vitest/globals" />

import { describe, it, expect, vi, afterEach } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { computeDeliveryFee } from "@scheniders/shared";
import type { StoreCommerceConfig, StoreConfigV2, GovernorateShippingConfig } from "@scheniders/shared";
import { deliveryTimeLine } from "@scheniders/shared/service-promises";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { EditorLocaleProvider } from "@/lib/editor-locale-context";
import { ShippingScreen } from "./shipping-screen";
import { shippingModeOf } from "@/lib/shipping-mode";

afterEach(cleanup);

function makeBuilder(shipping?: GovernorateShippingConfig) {
    const setConfig = vi.fn();
    const config = {
        schema_version: 2,
        commerce: shipping ? { shipping } : undefined,
    } as unknown as StoreConfigV2;
    return { builder: { config, setConfig } as unknown as UseStoreBuilderV2Return, setConfig, config };
}

/** A store whose commerce settings hold `commerce`, delivery times included. */
function makeStore(commerce: Pick<StoreCommerceConfig, "shipping" | "delivery_promise">) {
    const setConfig = vi.fn();
    const config = { schema_version: 2, commerce } as unknown as StoreConfigV2;
    return { builder: { config, setConfig } as unknown as UseStoreBuilderV2Return, setConfig, config };
}

function applyLast(setConfig: ReturnType<typeof vi.fn>, config: StoreConfigV2): StoreConfigV2 {
    const updater = setConfig.mock.calls.at(-1)?.[0] as (c: StoreConfigV2) => StoreConfigV2;
    return updater(config);
}

/** The screen on a store that keeps what it writes and shows it, as the
 *  editor does; every config written lands in `written`. */
function LiveShippingScreen({ initial, written }: { initial: StoreConfigV2; written: StoreConfigV2[] }) {
    const [config, setStored] = useState(initial);
    const setConfig = (update: (c: StoreConfigV2) => StoreConfigV2): void => {
        const next = update(config);
        written.push(next);
        setStored(next);
    };
    return <ShippingScreen builder={{ config, setConfig } as unknown as UseStoreBuilderV2Return} onClose={() => {}} />;
}

function showLive(shipping: GovernorateShippingConfig) {
    const written: StoreConfigV2[] = [];
    render(<LiveShippingScreen initial={makeBuilder(shipping).config} written={written} />);
    return written;
}

describe("shippingModeOf", () => {
    it("reads a store that was never configured as unset", () => {
        expect(shippingModeOf(undefined)).toBe("unset");
        expect(shippingModeOf({})).toBe("unset");
    });

    it("reads a zero fee as free", () => {
        expect(shippingModeOf({ default_rate: { fee_iqd: 0 } })).toBe("free");
    });

    it("does not call a zero fee free when a threshold rides along", () => {
        // A threshold under a free fee is dead config; it must not be mistaken
        // for the free answer, or saving would silently drop it.
        expect(
            shippingModeOf({ default_rate: { fee_iqd: 0, free_threshold_iqd: 50_000 } }),
        ).toBe("flat");
    });

    it("reads one fee as flat, and any override as per-governorate", () => {
        expect(shippingModeOf({ default_rate: { fee_iqd: 5000 } })).toBe("flat");
        expect(
            shippingModeOf({ default_rate: { fee_iqd: 5000 }, rates: { BA: { fee_iqd: 6000 } } }),
        ).toBe("by_governorate");
        // An override with no default is still per-governorate.
        expect(shippingModeOf({ rates: { BA: { fee_iqd: 6000 } } })).toBe("by_governorate");
    });
});

describe("ShippingScreen — choosing an answer", () => {
    it("warns that an unconfigured store is charging platform defaults", () => {
        const { builder } = makeBuilder();
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        expect(screen.getByTestId("shipping-screen").dataset.shippingMode).toBe("unset");
        expect(screen.getByTestId("shipping-unset-warning")).toBeTruthy();
        // The figures in that warning are the ones computeDeliveryFee actually
        // falls back to, so the warning cannot drift from the behaviour.
        expect(computeDeliveryFee(30_000, 1, {})).toBe(5000);
        expect(computeDeliveryFee(75_000, 1, {})).toBe(0);
    });

    it("free delivery writes a zero fee and nothing else", () => {
        const { builder, setConfig, config } = makeBuilder({
            default_rate: { fee_iqd: 5000, free_threshold_iqd: 75_000 },
            rates: { BA: { fee_iqd: 6000 } },
        });
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        fireEvent.click(screen.getByTestId("shipping-mode-free"));
        const next = applyLast(setConfig, config).commerce?.shipping;
        expect(next).toEqual({ default_rate: { fee_iqd: 0 } });
        // And that is genuinely free at the till, for any basket or governorate.
        expect(computeDeliveryFee(30_000, 1, { shipping: next, governorate: "BA" })).toBe(0);
        expect(computeDeliveryFee(500_000, 2, { shipping: next })).toBe(0);
    });

    it("keeps the fee when moving from free back to one fee", () => {
        const { builder, setConfig, config } = makeBuilder({ default_rate: { fee_iqd: 7000 } });
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        fireEvent.click(screen.getByTestId("shipping-mode-free"));
        expect(applyLast(setConfig, config).commerce?.shipping?.default_rate?.fee_iqd).toBe(0);
    });

    it("hides the fee inputs on free, and the governorate table unless it is per-governorate", () => {
        const { builder } = makeBuilder({ default_rate: { fee_iqd: 0 } });
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        expect(screen.queryByTestId("shipping-default-fee")).toBeNull();
        expect(screen.queryByTestId("shipping-gov-BA")).toBeNull();
    });

    it("opens the governorate table on choosing per-governorate for a store with no overrides yet", () => {
        const flat = makeBuilder({ default_rate: { fee_iqd: 5000 } });
        render(<ShippingScreen builder={flat.builder} onClose={() => {}} />);
        expect(screen.queryByTestId("shipping-gov-BA")).toBeNull();
        fireEvent.click(screen.getByTestId("shipping-mode-by_governorate"));
        // The builder keeps the config it was given here, as it would until a rate is typed.
        expect(screen.getByTestId("shipping-gov-BA")).toBeTruthy();
        // Choosing the mode alone writes no per-governorate rows.
        const written = applyLast(flat.setConfig, flat.config);
        expect(written.commerce?.shipping?.rates).toBeUndefined();
        expect(written.commerce?.shipping?.default_rate?.fee_iqd).toBe(5000);
    });

    it("leaves the table when another answer is chosen", () => {
        const flat = makeBuilder({ default_rate: { fee_iqd: 5000 } });
        render(<ShippingScreen builder={flat.builder} onClose={() => {}} />);
        fireEvent.click(screen.getByTestId("shipping-mode-by_governorate"));
        fireEvent.click(screen.getByTestId("shipping-mode-flat"));
        expect(screen.queryByTestId("shipping-gov-BA")).toBeNull();
    });

    it("shows the governorate table only in the per-governorate answer", () => {
        const flat = makeBuilder({ default_rate: { fee_iqd: 5000 } });
        const { unmount } = render(<ShippingScreen builder={flat.builder} onClose={() => {}} />);
        expect(screen.getByTestId("shipping-default-fee")).toBeTruthy();
        expect(screen.queryByTestId("shipping-gov-BA")).toBeNull();
        unmount();
        cleanup();

        const perGov = makeBuilder({
            default_rate: { fee_iqd: 5000 },
            rates: { BA: { fee_iqd: 6000 } },
        });
        render(<ShippingScreen builder={perGov.builder} onClose={() => {}} />);
        expect(screen.getByTestId("shipping-gov-BA")).toBeTruthy();
    });
});

describe("ShippingScreen — editing rates", () => {
    it("sets the default fee", () => {
        const { builder, setConfig, config } = makeBuilder({ default_rate: { fee_iqd: 5000 } });
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        fireEvent.change(screen.getByTestId("shipping-default-fee"), {
            target: { value: "6000" },
        });
        expect(applyLast(setConfig, config).commerce?.shipping?.default_rate).toEqual({
            fee_iqd: 6000,
        });
    });

    it("never saves per-governorate fees without the fee for the other governorates", () => {
        // Emptying the box to type a new fee: meanwhile the store keeps its
        // fee, so no governorate falls to the platform's 5,000, free over
        // 75,000, which the cart would have to state.
        const { builder, setConfig, config } = makeBuilder({
            default_rate: { fee_iqd: 5000 },
            rates: { BA: { fee_iqd: 6000 } },
        });
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        const box = screen.getByTestId("shipping-default-fee") as HTMLInputElement;
        fireEvent.change(box, { target: { value: "" } });
        expect(box.value).toBe("");
        expect(setConfig).not.toHaveBeenCalled();
        fireEvent.change(box, { target: { value: "7000" } });
        expect(applyLast(setConfig, config).commerce?.shipping).toEqual({
            default_rate: { fee_iqd: 7000 },
            rates: { BA: { fee_iqd: 6000 } },
        });
    });

    it("shows the fee the store keeps in a box left empty", () => {
        const { builder, setConfig } = makeBuilder({ default_rate: { fee_iqd: 5000 } });
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        const box = screen.getByTestId("shipping-default-fee") as HTMLInputElement;
        fireEvent.change(box, { target: { value: "" } });
        // A one-fee store stays a one-fee store: its fee box does not vanish.
        expect(screen.getByTestId("shipping-screen").dataset.shippingMode).toBe("flat");
        fireEvent.blur(box);
        expect(box.value).toBe("5000");
        expect(setConfig).not.toHaveBeenCalled();
    });

    it("sets a per-governorate override fee", () => {
        const { builder, setConfig, config } = makeBuilder({
            default_rate: { fee_iqd: 5000 },
            rates: { BA: { fee_iqd: 6000 } },
        });
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        fireEvent.change(screen.getByTestId("shipping-fee-BA"), {
            target: { value: "8000" },
        });
        expect(applyLast(setConfig, config).commerce?.shipping?.rates?.BA).toEqual({
            fee_iqd: 8000,
        });
    });

    it("a governorate's fee left blank charges it the default fee again", () => {
        const written = showLive({
            default_rate: { fee_iqd: 5000 },
            rates: { BA: { fee_iqd: 8000 }, NI: { fee_iqd: 7000 } },
        });
        const box = screen.getByTestId("shipping-fee-BA");
        fireEvent.change(box, { target: { value: "" } });
        fireEvent.blur(box);
        expect(written.at(-1)?.commerce?.shipping).toEqual({
            default_rate: { fee_iqd: 5000 },
            rates: { NI: { fee_iqd: 7000 } },
        });
        expect(screen.getByTestId("shipping-fee-BA").getAttribute("placeholder")).toBe("default");
        expect((screen.getByTestId("shipping-fee-BA") as HTMLInputElement).value).toBe("");
    });

    it("toggles the open-before-paying promise without touching the rest of returns_policy", () => {
        const setConfig = vi.fn();
        const config = {
            schema_version: 2,
            commerce: { returns_policy: { window_days: 7 } },
        } as unknown as StoreConfigV2;
        const builder = { config, setConfig } as unknown as UseStoreBuilderV2Return;
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        const box = screen.getByTestId("shipping-inspect-before-paying");
        expect(box.getAttribute("aria-checked")).toBe("false");
        fireEvent.click(box);
        const on = applyLast(setConfig, config);
        expect(on.commerce?.returns_policy).toEqual({ window_days: 7, inspect_before_paying: true });

        // The mock builder never re-renders, so mount again on the "on" config to turn it off.
        cleanup();
        const setConfig2 = vi.fn();
        render(
            <ShippingScreen
                builder={{ config: on, setConfig: setConfig2 } as unknown as UseStoreBuilderV2Return}
                onClose={() => {}}
            />,
        );
        const box2 = screen.getByTestId("shipping-inspect-before-paying");
        expect(box2.getAttribute("aria-checked")).toBe("true");
        fireEvent.click(box2);
        expect(applyLast(setConfig2, on).commerce?.returns_policy).toEqual({ window_days: 7 });
    });
});

describe("ShippingScreen — the delivery time a rate carries", () => {
    /** A free store with a time on its default rate, as stores held times
     *  before the store-wide setting (scheniders-iraq as read on 30 Nov 2026). */
    const TIMED_FREE: GovernorateShippingConfig = { default_rate: { fee_iqd: 0, eta_hours: 24 } };

    /** Choose an answer on a screen showing `config`; the config it writes. */
    function choose(config: StoreConfigV2, mode: "free" | "flat" | "by_governorate"): StoreConfigV2 {
        const setConfig = vi.fn();
        render(
            <ShippingScreen
                builder={{ config, setConfig } as unknown as UseStoreBuilderV2Return}
                onClose={() => {}}
            />,
        );
        fireEvent.click(screen.getByTestId(`shipping-mode-${mode}`));
        cleanup();
        return applyLast(setConfig, config);
    }

    it("choosing an answer changes what delivery costs, never how long it takes", () => {
        let config = makeBuilder(TIMED_FREE).config;
        config = choose(config, "flat");
        expect(config.commerce?.shipping).toEqual({ default_rate: { fee_iqd: 5000, eta_hours: 24 } });
        config = choose(config, "by_governorate");
        expect(config.commerce?.shipping).toEqual({ default_rate: { fee_iqd: 5000, eta_hours: 24 } });
        config = choose(config, "free");
        expect(config.commerce?.shipping).toEqual(TIMED_FREE);
    });

    it("one fee keeps the default rate's threshold and time, and drops the governorate rows", () => {
        const { config } = makeBuilder({
            default_rate: { fee_iqd: 6000, free_threshold_iqd: 90_000, eta_hours: 48 },
            rates: { BA: { fee_iqd: 8000, eta_hours: 72 } },
        });
        expect(choose(config, "flat").commerce?.shipping).toEqual({
            default_rate: { fee_iqd: 6000, free_threshold_iqd: 90_000, eta_hours: 48 },
        });
        expect(choose(config, "free").commerce?.shipping).toEqual({ default_rate: { fee_iqd: 0, eta_hours: 48 } });
    });

    it("editing a fee or a threshold keeps the rate's time", () => {
        const { builder, setConfig, config } = makeBuilder({
            default_rate: { fee_iqd: 5000, eta_hours: 24 },
            rates: { BA: { fee_iqd: 6000, eta_hours: 48 } },
        });
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        fireEvent.change(screen.getByTestId("shipping-default-fee"), { target: { value: "6000" } });
        expect(applyLast(setConfig, config).commerce?.shipping?.default_rate).toEqual({ fee_iqd: 6000, eta_hours: 24 });
        fireEvent.change(screen.getByTestId("shipping-default-threshold"), { target: { value: "90000" } });
        expect(applyLast(setConfig, config).commerce?.shipping?.default_rate).toEqual({
            fee_iqd: 5000,
            free_threshold_iqd: 90_000,
            eta_hours: 24,
        });
        fireEvent.change(screen.getByTestId("shipping-fee-BA"), { target: { value: "8000" } });
        expect(applyLast(setConfig, config).commerce?.shipping?.rates?.BA).toEqual({ fee_iqd: 8000, eta_hours: 48 });
        fireEvent.change(screen.getByTestId("shipping-threshold-BA"), { target: { value: "50000" } });
        expect(applyLast(setConfig, config).commerce?.shipping?.rates?.BA).toEqual({
            fee_iqd: 6000,
            free_threshold_iqd: 50_000,
            eta_hours: 48,
        });
    });

    it("a fee retyped through an empty box keeps the rate and its time, and the answer stays", () => {
        // scheniders-iraq choosing one fee, then backspacing the 5,000 to type its own.
        const written = showLive(TIMED_FREE);
        fireEvent.click(screen.getByTestId("shipping-mode-flat"));
        expect(written.at(-1)?.commerce?.shipping).toEqual({ default_rate: { fee_iqd: 5000, eta_hours: 24 } });

        const box = screen.getByTestId("shipping-default-fee") as HTMLInputElement;
        fireEvent.change(box, { target: { value: "" } });
        // An empty box is no fee: nothing is written, the box and the answer stay.
        expect(written).toHaveLength(1);
        expect(screen.getByTestId("shipping-screen").dataset.shippingMode).toBe("flat");
        expect(screen.getByTestId("shipping-default-fee")).toBe(box);
        expect(screen.queryByTestId("shipping-unset-warning")).toBeNull();

        fireEvent.change(box, { target: { value: "7000" } });
        const shipping = written.at(-1)?.commerce?.shipping;
        expect(shipping).toEqual({ default_rate: { fee_iqd: 7000, eta_hours: 24 } });
        expect(deliveryTimeLine({ shipping }, "en")).toBe("Your order arrives within 1 day");
        expect(screen.getByTestId("shipping-time-line").textContent).toBe("Your order arrives within 1 day");
    });

    it("a fee box left empty shows the fee the store holds again", () => {
        const written = showLive({ default_rate: { fee_iqd: 5000, free_threshold_iqd: 90_000, eta_hours: 24 } });
        const box = screen.getByTestId("shipping-default-fee") as HTMLInputElement;
        fireEvent.change(box, { target: { value: "" } });
        fireEvent.blur(box);
        expect(written).toHaveLength(0);
        expect(box.value).toBe("5000");
    });

    it("a governorate's fee retyped through an empty box keeps its threshold and time", () => {
        const written = showLive({
            default_rate: { fee_iqd: 5000, eta_hours: 72 },
            rates: { BA: { fee_iqd: 6000, free_threshold_iqd: 50_000, eta_hours: 24 } },
        });
        const box = screen.getByTestId("shipping-fee-BA");
        fireEvent.change(box, { target: { value: "" } });
        expect(written).toHaveLength(0);
        expect((screen.getByTestId("shipping-threshold-BA") as HTMLInputElement).disabled).toBe(false);
        fireEvent.change(box, { target: { value: "8000" } });
        fireEvent.blur(box);
        expect(written.at(-1)?.commerce?.shipping?.rates?.BA).toEqual({
            fee_iqd: 8000,
            free_threshold_iqd: 50_000,
            eta_hours: 24,
        });
    });
});

describe("ShippingScreen — «وقت التوصيل»", () => {
    /** Times a free store's rate carried before the store-wide setting. */
    const TIMED_FREE = { shipping: { default_rate: { fee_iqd: 0, eta_hours: 24 } } };

    const select = (side: "baghdad" | "provinces") =>
        screen.getByTestId(`shipping-time-${side}`) as HTMLSelectElement;

    function show(commerce: Pick<StoreCommerceConfig, "shipping" | "delivery_promise">) {
        const store = makeStore(commerce);
        render(<ShippingScreen builder={store.builder} onClose={() => {}} />);
        return store;
    }

    /** Pick `value` ("" = none) on one side; the config written and its history label. */
    function pick(commerce: Pick<StoreCommerceConfig, "shipping" | "delivery_promise">, side: "baghdad" | "provinces", value: string) {
        const { setConfig, config } = show(commerce);
        fireEvent.change(select(side), { target: { value } });
        const label = setConfig.mock.calls.at(-1)?.[1];
        cleanup();
        return { written: applyLast(setConfig, config), label };
    }

    it("sits between the fee settings and «وعد عند الباب», its selects 44px targets", () => {
        show({ shipping: { default_rate: { fee_iqd: 5000 } } });
        const block = screen.getByTestId("shipping-time");
        const fee = screen.getByTestId("shipping-default-fee");
        const door = screen.getByTestId("shipping-inspect-before-paying");
        expect(fee.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(block.compareDocumentPosition(door) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(select("baghdad").className).toContain("h-11");
        expect(select("provinces").className).toContain("h-11");
    });

    it("starts from the times customers read, a time left on the rates included", () => {
        show(TIMED_FREE);
        expect([select("baghdad").value, select("provinces").value]).toEqual(["24", "24"]);
        cleanup();
        show({ ...TIMED_FREE, delivery_promise: { baghdad_hours: 12, provinces_hours: 72 } });
        expect([select("baghdad").value, select("provinces").value]).toEqual(["12", "72"]);
        cleanup();
        show({ shipping: { default_rate: { fee_iqd: 5000 } } });
        expect([select("baghdad").value, select("provinces").value]).toEqual(["", ""]);
    });

    it("offers none, then 6 hours to 7 days in the words customers read them", () => {
        show({});
        expect([...select("baghdad").options].map((o) => [o.value, o.textContent])).toEqual([
            ["", "Not set"],
            ["6", "6h"],
            ["12", "12h"],
            ["24", "1 day"],
            ["48", "2 days"],
            ["72", "3 days"],
            ["96", "4 days"],
            ["120", "5 days"],
            ["168", "7 days"],
        ]);
        cleanup();
        render(
            <EditorLocaleProvider value="ar">
                <ShippingScreen builder={makeStore({}).builder} onClose={() => {}} />
            </EditorLocaleProvider>,
        );
        expect(screen.getByTestId("shipping-time").querySelector("h3")?.textContent).toBe("وقت التوصيل");
        expect([...select("provinces").options].map((o) => o.textContent)).toEqual([
            "ما محدد",
            "6 ساعات",
            "12 ساعة",
            "يوم واحد",
            "يومين",
            "3 أيام",
            "4 أيام",
            "5 أيام",
            "7 أيام",
        ]);
    });

    it("shows a stored time that is not one of the choices as its own option", () => {
        show({ delivery_promise: { baghdad_hours: 8, provinces_hours: 144 } });
        expect(select("baghdad").value).toBe("8");
        expect(select("baghdad").selectedOptions[0]?.textContent).toBe("8h");
        expect(select("provinces").value).toBe("144");
        expect(select("provinces").selectedOptions[0]?.textContent).toBe("6 days");
    });

    it("reads a stored value that is no time as not set, as customers read none, and a choice writes whole hours over it", () => {
        show({ delivery_promise: { baghdad_hours: -5, provinces_hours: 0 } });
        expect([select("baghdad").value, select("provinces").value]).toEqual(["", ""]);
        cleanup();
        // A fraction reads rounded up, as a rate's time does; no time is no time.
        const { written } = pick({ delivery_promise: { baghdad_hours: 5.5, provinces_hours: Number.NaN } }, "provinces", "48");
        expect(written.commerce?.delivery_promise).toEqual({ baghdad_hours: 6, provinces_hours: 48 });
    });

    it("a choice writes both times to the store-wide setting, the other as customers read it, and no time stays on the rates", () => {
        const { written, label } = pick(
            { shipping: { default_rate: { fee_iqd: 0, eta_hours: 24 }, rates: { BA: { fee_iqd: 6000, eta_hours: 6 } } } },
            "baghdad",
            "12",
        );
        expect(written.commerce?.delivery_promise).toEqual({ baghdad_hours: 12, provinces_hours: 24 });
        expect(written.commerce?.shipping).toEqual({ default_rate: { fee_iqd: 0 }, rates: { BA: { fee_iqd: 6000 } } });
        expect(label).toBe("Edit Delivery time");
    });

    it("none removes that time, and none for both leaves the store saying no time", () => {
        expect(
            pick({ delivery_promise: { baghdad_hours: 12, provinces_hours: 72 } }, "baghdad", "").written.commerce
                ?.delivery_promise,
        ).toEqual({ provinces_hours: 72 });
        // A field the block does not set stays.
        expect(
            pick({ delivery_promise: { provinces_hours: 72, governorates_covered: 18 } }, "provinces", "").written
                .commerce?.delivery_promise,
        ).toEqual({ governorates_covered: 18 });

        // A store whose rate carried the time: none, then none again, and no time comes back.
        const once = pick(TIMED_FREE, "baghdad", "").written.commerce;
        expect(once?.delivery_promise).toEqual({ provinces_hours: 24 });
        const twice = pick({ shipping: once?.shipping, delivery_promise: once?.delivery_promise }, "provinces", "")
            .written.commerce;
        expect(twice).not.toHaveProperty("delivery_promise");
        expect(twice?.shipping).toEqual({ default_rate: { fee_iqd: 0 } });
        expect(deliveryTimeLine(twice, "ar")).toBeNull();
        show({ shipping: twice?.shipping });
        expect([select("baghdad").value, select("provinces").value]).toEqual(["", ""]);
    });

    it("previews the line customers read, or says the store states no time", () => {
        const store = show({ delivery_promise: { baghdad_hours: 12, provinces_hours: 24 } });
        const line = screen.getByTestId("shipping-time-line").textContent;
        expect(line).toBe("Baghdad within 12h, other governorates within 1 day");
        expect(line).toBe(deliveryTimeLine(store.config.commerce, "en"));
        expect(screen.queryByTestId("shipping-time-unset")).toBeNull();
        cleanup();
        show({ shipping: { default_rate: { fee_iqd: 5000 } } });
        expect(screen.queryByTestId("shipping-time-line")).toBeNull();
        expect(screen.getByTestId("shipping-time-unset").textContent).toBe(
            "No delivery time is set, so your store doesn't tell customers when an order arrives.",
        );
    });
});

describe("ShippingScreen — the preview", () => {
    it("prices the baskets with the same function checkout uses", () => {
        const shipping: GovernorateShippingConfig = {
            default_rate: { fee_iqd: 5000, free_threshold_iqd: 75_000 },
        };
        const { builder } = makeBuilder(shipping);
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        // 30,000 is under the threshold and 80,000 is over it, so the strip
        // has to show the fee on one row and free on the other.
        const under = screen.getByTestId("shipping-preview-30000").textContent ?? "";
        const over = screen.getByTestId("shipping-preview-80000").textContent ?? "";
        expect(computeDeliveryFee(30_000, 1, { shipping, governorate: "BG" })).toBe(5000);
        expect(computeDeliveryFee(80_000, 1, { shipping, governorate: "BG" })).toBe(0);
        expect(under).toContain("5,000");
        expect(over).not.toContain("5,000");
    });

    it("says free to every governorate, not a zero figure per basket, when delivery is free", () => {
        const { builder } = makeBuilder({ default_rate: { fee_iqd: 0 } });
        render(<ShippingScreen builder={builder} onClose={() => {}} />);
        const line = screen.getByTestId("shipping-preview-free-everywhere").textContent ?? "";
        expect(line).toContain("free to every governorate");
        // One line, not a per-basket list that reads like a threshold offer.
        expect(screen.queryByTestId("shipping-preview-30000")).toBeNull();
    });
});
