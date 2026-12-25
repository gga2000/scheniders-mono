import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SeenLists } from "@/lib/price-list";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc } }));

import { usePriceLists, useSavePriceList, type PriceListToSave } from "./use-price-lists";

/** The database: one wholesale list, and whether a save stands on it as it is. */
let list = { look: "menu", link_code: "a1b2c3d4e5f6", saved_at: "t0", items: [], opens_week: 0, orders_week: 0 };
let saves = 0;

beforeEach(() => {
    saves = 0;
    list = { ...list, look: "menu", saved_at: "t0" };
    rpc.mockReset().mockImplementation(async (name: string, args: { p_look: string; p_seen: string | null }) => {
        if (name === "my_price_lists") return { data: { wholesale: list }, error: null };
        if (args.p_seen !== list.saved_at) return { data: null, error: { code: "PT409", message: "saved elsewhere" } };
        list = { ...list, look: args.p_look, saved_at: `t${++saves}` };
        return { data: { link_code: list.link_code, saved_at: list.saved_at }, error: null };
    });
});

async function page() {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => ({ lists: usePriceLists(), save: useSavePriceList() }), { wrapper });
    await waitFor(() => expect(result.current.lists.data).toBeDefined());
    const seen: SeenLists = { retail: null, wholesale: "t0" };
    return { result, save: (look: PriceListToSave["look"]) => result.current.save.mutateAsync({ kind: "wholesale", look, items: [], seen }) };
}

describe("useSavePriceList", () => {
    it("stands a save that had to wait on the one before it, not on the list the page opened with", async () => {
        const { result, save } = await page();
        await act(async () => { await Promise.all([save("poster"), save("shanasheel")]); });
        expect(rpc.mock.calls.filter(([name]) => name === "save_price_list").map(([, args]) => [args.p_look, args.p_seen])).toEqual([["poster", "t0"], ["shanasheel", "t1"]]);
        await waitFor(() => expect(result.current.lists.data?.wholesale).toMatchObject({ look: "shanasheel", saved_at: "t2" }));
    });

    it("reads the list again when another device saved it first, and writes nothing over it", async () => {
        const { result, save } = await page();
        list = { ...list, look: "poster", saved_at: "t9" };
        await act(async () => { await expect(save("shanasheel")).rejects.toMatchObject({ code: "PT409" }); });
        await waitFor(() => expect(result.current.lists.data?.wholesale).toMatchObject({ look: "poster", saved_at: "t9" }));
    });
});
