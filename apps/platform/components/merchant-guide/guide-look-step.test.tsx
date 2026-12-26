import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";

const authedFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
vi.mock("@/lib/authed-fetch", async (original) => ({
    ...(await original<typeof import("@/lib/authed-fetch")>()),
    authedFetch: (url: string, init?: RequestInit) => authedFetch(url, init),
}));
vi.mock("next/navigation", async () => ({
    useSearchParams: (await import("@/lib/testing/address")).useAddressParams,
}));
vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light" }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, params?: Record<string, string | number>) => (params ? `${key}: ${Object.values(params).join(", ")}` : key),
        language: "en",
    }),
    useTextDir: () => "ltr",
}));
const me = vi.hoisted(() => ({ allLooks: true }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ user: { id: "u1" }, tenantId: "t1", role: "admin" }) }));
vi.mock("@/hooks/use-tenant", () => ({
    useTenant: () => ({ data: { id: "t1", slug: "rand", business_name: "Rand" } }),
    useBusinessTypes: () => ["clothing"],
}));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeature: () => ({ allowed: me.allLooks, needs: "growth", plan: "starter" }) }));
vi.mock("@/hooks/use-storefront-url", () => ({ useStorefrontUrlState: () => ({ url: "https://rand.shops.test", resolved: true }) }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast }));

import { WALL_LOOKS } from "@/lib/look-shops/wall-looks";
import type { LookChangeReply, LookChangeRequest, ShopLooksReply } from "@/lib/look-switch/contract";
import { MORE_LOOKS_SHOWN } from "@/lib/merchant-guide/look-card";
import { stubElementSize } from "@/lib/testing/element-size";
import { useSupportStore } from "@/store/use-support-store";
import { GuideLookStep } from "./guide-look-step";
import { guideShopKey } from "./use-merchant-guide-data";

/** A clothes shop on its first day: its name and logo are in, it never opened, and it wears the sign-up look. */
const SHOP: ShopLooksReply = {
    status: { open: false, look: "scheniders_original", waiting: null, back: null, unpublished: false },
    trades: ["clothing"],
    free_look: "boutique",
    ordering: "product",
    product_path: null,
    colors: ["#d91f36"],
};

const server = {
    read: vi.fn<() => Promise<ShopLooksReply>>(),
    change: vi.fn<(wanted: LookChangeRequest) => Promise<LookChangeReply>>(),
};
class Refused {
    constructor(
        readonly status: number,
        readonly error: string,
    ) {}
}

// The window's code is fetched when a look first opens. Reading it here keeps a slow machine from timing that out.
beforeAll(() => import("@/components/store-looks/look-picker"));
beforeEach(() => {
    vi.clearAllMocks();
    server.read.mockResolvedValue(SHOP);
    server.change.mockImplementation(async ({ look }) => {
        const status = { ...SHOP.status, look };
        server.read.mockResolvedValue({ ...SHOP, status });
        return { status, store_url: null };
    });
    authedFetch.mockImplementation(async (url, init) => {
        if (url === "/api/support") return Response.json({ success: true, data: { whatsapp: null } });
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        const step = url === "/api/store-looks" ? "read" : url === "/api/store-looks/change" ? "change" : null;
        if (!step) throw new Error(`nothing answers ${url}`);
        try {
            return Response.json({ success: true, data: await server[step](body) });
        } catch (no) {
            if (!(no instanceof Refused)) throw no;
            return Response.json({ success: false, error: no.error }, { status: no.status });
        }
    });
    stubElementSize(1084, 900);
    window.history.replaceState(null, "", "/dashboard");
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    me.allLooks = true;
    useSupportStore.getState().close();
});

function show() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidated = vi.spyOn(queryClient, "invalidateQueries");
    const onBack = vi.fn();
    const onDone = vi.fn();
    render(
        <QueryClientProvider client={queryClient}>
            <GuideLookStep tenantId="t1" onBack={onBack} onDone={onDone} />
        </QueryClientProvider>,
    );
    return { onBack, onDone, invalidated };
}
const tiles = () => screen.queryAllByTestId("merchant-guide-look-tile");
const shown = () => tiles().map((tile) => tile.dataset.look ?? "");
const tile = (look: string) => {
    const found = tiles().find((each) => each.dataset.look === look);
    if (!found) throw new Error(`${look} is not on the card`);
    return found;
};
const tagOf = (look: string) => tile(look).querySelector("[data-tag]")?.getAttribute("data-tag") ?? null;
const readShop = () => waitFor(() => expect(tiles()).toHaveLength(3));

describe("the look card right after the logo (Ali's vote, 25 Dec)", () => {
    it("shows three looks for what the shop sells, the one made for its trade first, each from its real front page", async () => {
        show();
        expect(screen.getByRole("dialog", { name: "guide.look.title" })).toBeTruthy();
        await readShop();
        expect(shown()).toEqual(["boutique", "t7_nafnuf", "t7_qamsala"]);
        expect(tile("boutique").querySelector("img")?.getAttribute("src")).toBe("/looks/boutique-top.webp");
        expect(screen.getByText("guide.look.forTrade: Clothes, shoes & bags")).toBeTruthy();
    });

    it("says which look the shop keeps when it is not one of the three, and marks it when it is", async () => {
        show();
        await readShop();
        expect(screen.getByTestId("merchant-guide-look-kept").textContent).toBe("guide.look.kept: The original");
        expect(shown().map(tagOf)).toEqual([null, null, null]);

        cleanup();
        server.read.mockResolvedValue({ ...SHOP, status: { ...SHOP.status, look: "t7_nafnuf" } });
        show();
        await readShop();
        await waitFor(() => expect(tagOf("t7_nafnuf")).toBe("now"));
        expect(screen.queryByTestId("merchant-guide-look-kept")).toBeNull();
    });

    it("opens a look as its preview shop, and picking it there puts it on the shop's draft", async () => {
        const { onDone, invalidated } = show();
        await readShop();
        fireEvent.click(tile("t7_nafnuf"));
        const shop = await screen.findByRole("dialog", { name: /Nafnuf/ });
        expect(window.location.search).toBe("?look=t7_nafnuf");
        // The card steps aside for the look's own window.
        expect(screen.queryByTestId("merchant-guide-look")).toBeNull();

        fireEvent.click(within(shop).getByText("looks.pick"));
        await waitFor(() => expect(server.change).toHaveBeenCalledWith({ look: "t7_nafnuf", how: "draft" }));
        await waitFor(() => expect(window.location.search).toBe(""));
        expect(await screen.findByTestId("merchant-guide-look")).toBeTruthy();
        await waitFor(() => expect(tagOf("t7_nafnuf")).toBe("now"));
        expect(screen.queryByTestId("merchant-guide-look-kept")).toBeNull();
        // The guide reads the shop again; the card itself waits for «التالي».
        expect(invalidated).toHaveBeenCalledWith({ queryKey: guideShopKey("t1") });
        expect(onDone).not.toHaveBeenCalled();
    });

    it("changes nothing when the look picked is the one the shop has", async () => {
        server.read.mockResolvedValue({ ...SHOP, status: { ...SHOP.status, look: "boutique" } });
        show();
        await readShop();
        await waitFor(() => expect(tagOf("boutique")).toBe("now"));
        fireEvent.click(tile("boutique"));
        fireEvent.click(within(await screen.findByRole("dialog", { name: /Boutique/ })).getByText("looks.pick"));
        expect(await screen.findByTestId("merchant-guide-look")).toBeTruthy();
        expect(server.change).not.toHaveBeenCalled();
    });

    it("says when a look could not be put on, and the shop keeps its own", async () => {
        server.change.mockRejectedValueOnce(new Refused(500, "internal"));
        show();
        await readShop();
        fireEvent.click(tile("t7_qamsala"));
        fireEvent.click(within(await screen.findByRole("dialog", { name: /Qamsala/ })).getByText("looks.pick"));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith("looks.error.change"));
        expect(screen.getByTestId("merchant-guide-look-kept").textContent).toBe("guide.look.kept: The original");
    });

    it("waits on «التالي» while a look is being put on, then goes on", async () => {
        let finish: () => void = () => undefined;
        server.change.mockImplementationOnce(
            ({ look }) =>
                new Promise((done) => {
                    finish = () => done({ status: { ...SHOP.status, look }, store_url: null });
                }),
        );
        const { onDone } = show();
        await readShop();
        fireEvent.click(tile("t7_nafnuf"));
        fireEvent.click(within(await screen.findByRole("dialog", { name: /Nafnuf/ })).getByText("looks.pick"));
        const next = await screen.findByTestId("merchant-guide-look-next");
        await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(true));
        expect(within(tile("t7_nafnuf")).getByText("looks.choose.busy")).toBeTruthy();
        finish();
        await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(next);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("goes back with «رجوع», and leads to the whole wall", async () => {
        const { onBack, onDone } = show();
        await readShop();
        fireEvent.click(screen.getByTestId("merchant-guide-look-back"));
        expect(onBack).toHaveBeenCalledTimes(1);
        // The fourth tile, as big as the looks: other looks' pictures and how many more there are.
        const all = screen.getByTestId("merchant-guide-look-all");
        expect(all.getAttribute("href")).toBe("/store/looks");
        expect(within(all).getByText(`+${WALL_LOOKS.length - 3}`)).toBeTruthy();
        const pictures = Array.from(all.querySelectorAll("img"), (img) => img.getAttribute("src"));
        expect(pictures).toHaveLength(MORE_LOOKS_SHOWN);
        for (const id of shown()) expect(pictures).not.toContain(`/looks/${id}-top.webp`);
        // Keeping the shop's own look is a way on too.
        fireEvent.click(screen.getByTestId("merchant-guide-look-next"));
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("on a plan with one look, the others open to look at, closed", async () => {
        me.allLooks = false;
        show();
        await readShop();
        expect(tiles().filter((each) => each.dataset.locked !== undefined).map((each) => each.dataset.look)).toEqual(["t7_nafnuf", "t7_qamsala"]);
        fireEvent.click(tile("t7_nafnuf"));
        const shop = await screen.findByRole("dialog", { name: /Nafnuf/ });
        expect(within(shop).queryByText("looks.pick")).toBeNull();
        expect(within(shop).getByTestId("plan-locked-row-store.looks")).toBeTruthy();
    });

    it("gives a shop with no looks of its own three made for any shop", async () => {
        server.read.mockResolvedValue({ ...SHOP, trades: ["other"], free_look: "souq" });
        show();
        await readShop();
        expect(shown()).toEqual(["souq", "scheniders_original", "soft_light"]);
        await waitFor(() => expect(tagOf("scheniders_original")).toBe("now"));
        expect(screen.getByText("guide.look.forAny")).toBeTruthy();
    });

    it("says when the shop could not be read, reads it again, and lets the merchant go on meanwhile", async () => {
        server.read.mockRejectedValueOnce(new Refused(500, "internal"));
        const { onDone } = show();
        const failed = await screen.findByTestId("merchant-guide-look-failed");
        fireEvent.click(screen.getByTestId("merchant-guide-look-next"));
        expect(onDone).toHaveBeenCalledTimes(1);
        fireEvent.click(within(failed).getByRole("button"));
        await readShop();
    });

    it("steps aside while the help chat is open", async () => {
        show();
        await readShop();
        useSupportStore.getState().open();
        await waitFor(() => expect(screen.queryByTestId("merchant-guide-look")).toBeNull());
        useSupportStore.getState().close();
        expect(await screen.findByTestId("merchant-guide-look")).toBeTruthy();
    });
});
