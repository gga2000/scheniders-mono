// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { StockLane, StockTodayItem } from "@/lib/orders/stock-today";
import { StockPinChips } from "./stock-pin-chips";

const fill = (text: string, vars?: Record<string, string | number>) =>
    Object.entries(vars ?? {}).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), text);

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (_key: string, fallback: string, vars?: Record<string, string | number>) => fill(fallback, vars) }),
}));
vi.mock("@/components/products/product-thumb", () => ({ ProductThumb: () => null }));

const query = vi.hoisted(() => ({ value: { data: [] as StockTodayItem[], isSuccess: true } }));
const pins = vi.hoisted(() => ({ value: [] as StockTodayItem[] }));
vi.mock("@/hooks/use-stock-today-query", () => ({ useStockTodayQuery: () => query.value }));
vi.mock("@/hooks/use-stock-pins", () => ({ useStockPins: () => ({ pinned: pins.value }) }));

const lane = (left: number): StockLane => ({ onHand: left, reserved: 0, left, today: 0, waiting: 0 });
const item = (shortName: string, left: number, openBox: StockLane | null = null): StockTodayItem => ({
    key: shortName,
    productId: shortName,
    variantId: null,
    editable: true,
    name: shortName,
    shortName,
    variantName: null,
    sku: null,
    imageUrl: null,
    lowAt: 5,
    fresh: lane(left),
    openBox,
    state: "ok",
});

afterEach(() => {
    cleanup();
    pins.value = [];
    query.value = { data: [], isSuccess: true };
});

describe("StockPinChips", () => {
    it("shows what is left in plain numbers and open box quietly beside it", () => {
        pins.value = [item("Envoy", 82, lane(4))];
        render(<StockPinChips onOpen={() => {}} />);
        expect(screen.getByText("82")).toBeTruthy();
        expect(screen.getByText("+4 open box")).toBeTruthy();
    });

    it("says how many are short instead of a bare minus", () => {
        pins.value = [item("Perseviron", -45)];
        render(<StockPinChips onOpen={() => {}} />);
        expect(screen.getByText("45 short")).toBeTruthy();
        expect(screen.queryByText("−45")).toBeNull();
    });

    it("leaves out open box when none is left to sell", () => {
        pins.value = [item("Fusion", 3, lane(0))];
        render(<StockPinChips onOpen={() => {}} />);
        expect(screen.queryByText(/open box/)).toBeNull();
    });

    it("opens Stock today from a product, and from the hint when nothing is pinned", () => {
        const onOpen = vi.fn();
        pins.value = [item("Envoy", 82)];
        render(<StockPinChips onOpen={onOpen} />);
        fireEvent.click(screen.getByTitle("Envoy"));
        cleanup();
        pins.value = [];
        render(<StockPinChips onOpen={onOpen} />);
        fireEvent.click(screen.getByText("Pin products from Stock"));
        expect(onOpen).toHaveBeenCalledTimes(2);
    });

    it("renders nothing until the stock has loaded", () => {
        query.value = { data: [], isSuccess: false };
        pins.value = [item("Envoy", 82)];
        const { container } = render(<StockPinChips onOpen={() => {}} />);
        expect(container.firstChild).toBeNull();
    });
});
