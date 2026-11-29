/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render as rtlRender, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { StoreConfigV2 } from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { SingleProductScreen } from "./single-product-screen";

afterEach(cleanup);

/** The product picker reads the catalogue through react-query. */
function render(ui: React.ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    return rtlRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function makeBuilder(single_product_id?: string) {
    const setConfig = vi.fn();
    const config = {
        schema_version: 2,
        commerce: { whatsapp_number: "07700000000", ...(single_product_id ? { single_product_id } : {}) },
    } as unknown as StoreConfigV2;
    return { builder: { config, setConfig } as unknown as UseStoreBuilderV2Return, setConfig, config };
}

function applyLast(setConfig: ReturnType<typeof vi.fn>, config: StoreConfigV2): StoreConfigV2 {
    const updater = setConfig.mock.calls.at(-1)?.[0] as (c: StoreConfigV2) => StoreConfigV2;
    return updater(config);
}

describe("SingleProductScreen", () => {
    it("offers no clear button while the normal home shows", () => {
        const { builder } = makeBuilder();
        render(<SingleProductScreen builder={builder} onClose={() => {}} />);
        expect(screen.queryByTestId("single-product-clear")).toBeNull();
    });

    it("clearing removes the key and keeps the rest of commerce", () => {
        const { builder, setConfig, config } = makeBuilder("p1");
        render(<SingleProductScreen builder={builder} onClose={() => {}} />);
        fireEvent.click(screen.getByTestId("single-product-clear"));
        const next = applyLast(setConfig, config);
        expect(next.commerce && "single_product_id" in next.commerce).toBe(false);
        expect(next.commerce?.whatsapp_number).toBe("07700000000");
    });

    it("closes", () => {
        const onClose = vi.fn();
        const { builder } = makeBuilder();
        render(<SingleProductScreen builder={builder} onClose={onClose} />);
        fireEvent.click(screen.getByTestId("single-product-close"));
        expect(onClose).toHaveBeenCalled();
    });
});
