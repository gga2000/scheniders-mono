/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render as rtlRender, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { StoreConfigV2 } from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { FindingScreen } from "./finding-screen";

afterEach(cleanup);

function open(finding?: object) {
    const setConfig = vi.fn();
    const config = { schema_version: 2, commerce: { whatsapp_number: "07700000000", finding } } as unknown as StoreConfigV2;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    rtlRender(
        <QueryClientProvider client={client}>
            <FindingScreen builder={{ config, setConfig } as unknown as UseStoreBuilderV2Return} onClose={() => {}} />
        </QueryClientProvider>,
    );
    return () => (setConfig.mock.calls.at(-1)?.[0] as (c: StoreConfigV2) => StoreConfigV2)(config);
}

describe("FindingScreen", () => {
    it("shows what a store that set nothing does: questions wait for a yes", () => {
        open();
        const on = (key: string) => screen.getByTestId(`finding-${key}`).getAttribute("aria-checked");
        expect([on("ads_shelf"), on("seen_lately"), on("more_products"), on("wishes"), on("questions"), on("group_basket"), on("reorder")]).toEqual(["true", "true", "true", "true", "false", "true", "true"]);
    });

    it("saves one switch and keeps the rest", () => {
        const saved = open({ wishes: false });
        fireEvent.click(screen.getByTestId("finding-questions"));
        expect(saved().commerce).toEqual({ whatsapp_number: "07700000000", finding: { wishes: false, questions: true } });
    });

    it("hides the product picker with the shelf off", () => {
        open({ ads_shelf: false });
        expect(screen.queryByTestId("finding-ads-products")).toBeNull();
    });
});
