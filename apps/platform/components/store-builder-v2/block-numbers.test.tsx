/// <reference types="vitest/globals" />

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { SectionInstance } from "@scheniders/shared";
import { SectionListPanel } from "./section-list-panel";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeature: () => ({ allowed: true, needs: "growth", plan: "growth" }) }));

const sections: SectionInstance[] = [
    { id: "hero", type: "hero_image", enabled: true, base: {} },
    { id: "story", type: "brand_story", enabled: true, base: {} },
    { id: "hidden", type: "trust_strip", enabled: false, base: {} },
    { id: "bar", type: "sticky_cta_bar", enabled: true, base: {} },
    { id: "grid", type: "product_grid", enabled: true, base: {} },
];
const onChange = vi.fn<(next: SectionInstance[]) => void>();

function open(): void {
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <SectionListPanel pageId="home" pageLabel="Home" livePage="my-page" tenantId="t1" sections={sections} onChange={onChange} onAdd={() => {}} />
        </QueryClientProvider>,
    );
    fireEvent.click(screen.getByTestId("section-list-view-numbers"));
}

beforeEach(() => {
    rpc.mockReset();
    onChange.mockReset();
});
afterEach(cleanup);

it("shows the live page's numbers beside each block and moves the worst one below the next on the page", async () => {
    rpc.mockResolvedValue({
        data: [
            { block_id: "", reached: 200, tapped: 0 },
            { block_id: "hero", reached: 200, tapped: 8 },
            { block_id: "story", reached: 164, tapped: 0 },
            { block_id: "grid", reached: 60, tapped: 20 },
        ],
        error: null,
    });
    open();
    expect((await screen.findByTestId("block-number-story")).dataset.stop).toBe("true");
    expect(screen.getByTestId("block-number-story").textContent).toContain("82%reached it");
    expect(screen.getByTestId("block-number-hero").textContent).toContain("4% tapped");
    expect(screen.getByTestId("block-number-bar").textContent).toContain("Stays on the screen");
    expect(rpc).toHaveBeenCalledWith("storefront_block_numbers", { _tenant_id: "t1", _page: "my-page", _days: 7 });
    fireEvent.click(screen.getByTestId("block-numbers-move"));
    expect(onChange.mock.calls[0]?.[0].map((s) => s.id)).toEqual(["hero", "hidden", "bar", "grid", "story"]);
    fireEvent.click(screen.getByTestId("block-numbers-days-1"));
    expect(rpc).toHaveBeenLastCalledWith("storefront_block_numbers", { _tenant_id: "t1", _page: "my-page", _days: 1 });
});

it("says so when nobody came yet, and when the numbers can't be read", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    open();
    expect(await screen.findByTestId("block-numbers-empty")).toBeTruthy();
    cleanup();
    rpc.mockResolvedValue({ data: null, error: new Error("down") });
    open();
    expect(await screen.findByText("We couldn't load the numbers.")).toBeTruthy();
});
