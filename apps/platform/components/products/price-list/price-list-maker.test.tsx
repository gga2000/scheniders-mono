import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NO_LIVE_OFFERS, PRICE_LIST_LOOKS } from "@scheniders/shared";
import type { PriceListToSave } from "@/hooks/use-price-lists";
import type { MyPriceLists } from "@/lib/price-list";
import type { TenantRow } from "@/lib/frame-reads";
import type { Product } from "@/lib/supabase";

const save = vi.hoisted(() => vi.fn());
const openChat = vi.hoisted(() => vi.fn());
const warn = vi.hoisted(() => vi.fn());
const can = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ language: "en", t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k) }),
    useTextDir: () => "ltr",
}));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can }) }));
vi.mock("@/hooks/use-storefront-url", () => ({ useStorefrontUrl: () => "https://shop.test" }));
vi.mock("@/hooks/use-categories-query", () => ({ useCategoriesQuery: () => ({ data: [] }) }));
vi.mock("@/hooks/use-price-lists", () => ({
    useSavePriceList: () => ({ mutateAsync: save }),
    useChangePriceListLink: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/lib/open-whatsapp-chat", () => ({ openWhatsAppChat: openChat }));
vi.mock("@/hooks/use-toast", () => ({ toast: { warning: warn, error: vi.fn(), success: vi.fn() } }));
vi.mock("@scheniders/sections/price-list/fonts", () => ({ PRICE_LIST_FONTS: {} }));

import { PriceListMaker } from "./price-list-maker";

const shown: Partial<Product> = { status: "active", is_visible: true, stock_quantity: 5 };
const product = (id: string, price: number) => ({ ...shown, id, name: id, price, website_price: price, slug: id }) as Product;
const products = [product("Envoy", 23750), product("Fusion", 30000)];
const tenant = { id: "t", slug: "shop", business_name: "Shop", store_locale: "en" } as TenantRow;
const NINE = "2026-12-25T09:00:00+00:00";
const TEN = "2026-12-25T10:00:00+00:00";
/** When the saves of this page land. */
const NOON = "2026-12-25T12:00:00+00:00";
/** The list each save was made on. */
let stoodOn: Array<string | null> = [];
const saved: MyPriceLists = {
    retail: { look: "menu", link_code: "a1b2c3d4e5f6", saved_at: NINE, items: [{ product_id: "Envoy", price_iqd: null, min_pieces: null }], opens_week: 4, orders_week: 1 },
};
const wholesale = (saved_at: string, prices: Record<string, number>): MyPriceLists => ({
    wholesale: { look: "menu", link_code: "b1b2c3d4e5f6", saved_at, items: Object.entries(prices).map(([product_id, price_iqd]) => ({ product_id, price_iqd, min_pieces: 6 })), opens_week: 0, orders_week: 0 },
});
const maker = (lists: MyPriceLists, shop: readonly Product[]) => <PriceListMaker lists={lists} products={shop} sold={SOLD} live={NO_LIVE_OFFERS} tenant={tenant} />;
const SOLD = new Map<string, number>();
const show = (lists: MyPriceLists = saved, shop: readonly Product[] = products) => render(maker(lists, shop));
const tick = (name: string) => screen.getByRole("checkbox", { name });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const later = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const openWholesale = () => fireEvent.click(screen.getByRole("tab", { name: "priceList.kind.wholesale" }));
const priceBox = (name: string) => screen.getByRole("textbox", { name: `priceList.priceOf ${name}` }) as HTMLInputElement;
const type = (name: string, price: number) => fireEvent.change(priceBox(name), { target: { value: String(price) } });

beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.useFakeTimers();
    vi.clearAllMocks();
    can.mockReturnValue(true);
    stoodOn = [];
    save.mockImplementation(async ({ kind, seen }: PriceListToSave) => {
        stoodOn.push(seen[kind]);
        seen[kind] = NOON;
        return { link_code: "f1f2f3f4f5f6", saved_at: NOON };
    });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("the price list maker", () => {
    it("saves by itself, once, a moment after the last change", async () => {
        show();
        fireEvent.click(tick("Fusion"));
        await later(400);
        fireEvent.click(screen.getByRole("radio", { name: "priceList.look.poster" }));
        await later(400);
        expect(save).not.toHaveBeenCalled();
        await later(400);
        expect(save.mock.calls).toEqual([
            [expect.objectContaining({ kind: "retail", look: "poster", items: [expect.objectContaining({ product_id: "Envoy" }), { product_id: "Fusion", price_iqd: null, min_pieces: null }] })],
        ]);
        expect(stoodOn).toEqual([NINE]);
        expect(screen.getByText("priceList.saved")).toBeTruthy();
    });

    it("shows every look with the shop's own products, and saves the one picked large", async () => {
        show();
        const looks = (place: HTMLElement) => within(place).getAllByRole("radio");
        const picked = (place: HTMLElement) => looks(place).filter((look) => look.getAttribute("aria-checked") === "true").map((look) => look.textContent);
        const row = screen.getByRole("radiogroup", { name: "priceList.look.label" });
        expect(looks(row)).toHaveLength(PRICE_LIST_LOOKS.length);
        expect(picked(row)).toEqual([expect.stringMatching(/Envoy.*priceList\.look\.menu$/)]);
        fireEvent.click(screen.getByRole("button", { name: /priceList\.looks\.all/ }));
        const gallery = screen.getByRole("dialog", { name: "priceList.looks.title" });
        expect(looks(gallery)).toHaveLength(PRICE_LIST_LOOKS.length);
        expect(picked(gallery)).toEqual([expect.stringContaining("priceList.look.menu")]);
        fireEvent.click(within(gallery).getByRole("radio", { name: /priceList\.look\.velvet/ }));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(picked(row)).toEqual([expect.stringMatching(/priceList\.look\.velvet$/)]);
        await later(800);
        expect(save.mock.calls).toEqual([[expect.objectContaining({ kind: "retail", look: "velvet" })]]);
    });

    it("keeps a change when the page is left before it was saved", () => {
        const { unmount } = show();
        fireEvent.click(tick("Fusion"));
        unmount();
        expect(save).toHaveBeenCalledTimes(1);
    });

    it("says so when the list was not saved, and saves the same list on a second try", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        save.mockRejectedValueOnce(new Error("offline"));
        show();
        fireEvent.click(tick("Fusion"));
        await later(800);
        expect(screen.getByText("priceList.saveFailed")).toBeTruthy();
        press("priceList.retry");
        await later(0);
        expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
        expect(screen.queryByText("priceList.saveFailed")).toBeNull();
    });

    it("keeps an unpriced wholesale product off the list until its price is typed or filled", async () => {
        show();
        openWholesale();
        fireEvent.click(tick("Envoy"));
        fireEvent.click(tick("Fusion"));
        expect(screen.getAllByText("priceList.warn.needsPrice")).toHaveLength(2);
        expect((screen.getByRole("button", { name: "priceList.whatsapp" }) as HTMLButtonElement).disabled).toBe(true);
        type("Fusion", 24000);
        press("priceList.fill.go");
        await later(800);
        expect(save.mock.calls[0][0]).toMatchObject({
            kind: "wholesale",
            look: "shanasheel",
            items: [
                { product_id: "Envoy", price_iqd: 20000, min_pieces: 6 },
                { product_id: "Fusion", price_iqd: 24000, min_pieces: 6 },
            ],
        });
    });

    it("takes the least amount of a product sold by weight in kilos", async () => {
        const nuts = { ...product("Walnuts", 5000), sell_unit: "kg", unit_step: 0.25 } as Product;
        show(wholesale(NINE, { Walnuts: 4000 }), [nuts]);
        openWholesale();
        const least = screen.getByRole("textbox", { name: "priceList.minOf Walnuts" }) as HTMLInputElement;
        expect([least.value, least.nextSibling?.textContent]).toEqual(["1.5", "kg"]);
        fireEvent.change(least, { target: { value: "2.5" } });
        await later(800);
        expect(save.mock.calls[0][0].items).toEqual([{ product_id: "Walnuts", price_iqd: 4000, min_pieces: 10 }]);
    });

    it("saves a hidden product's wholesale price back with every change", async () => {
        const hidden = { ...product("Oud", 50000), is_visible: false } as Product;
        show(wholesale(NINE, { Oud: 41000, Envoy: 20000 }), [...products, hidden]);
        openWholesale();
        expect(screen.queryByRole("checkbox", { name: "Oud" })).toBeNull();
        expect(screen.getByText("priceList.count 1 2")).toBeTruthy();
        type("Envoy", 21000);
        await later(800);
        expect(save.mock.calls[0][0].items).toEqual([
            { product_id: "Oud", price_iqd: 41000, min_pieces: 6 },
            { product_id: "Envoy", price_iqd: 21000, min_pieces: 6 },
        ]);
    });

    it("changes a price on a full list, and says so when one more product does not fit", async () => {
        const full = Array.from({ length: 201 }, (_, i) => product(`P${i}`, 30000));
        show(wholesale(NINE, Object.fromEntries(full.slice(0, 200).map((p) => [p.id, 20000]))), full);
        openWholesale();
        type("P7", 25000);
        type("P200", 25000);
        await later(800);
        expect(warn.mock.calls).toEqual([["priceList.full 200"]]);
        const { items } = save.mock.calls[0][0];
        expect(items).toHaveLength(200);
        expect(items[7]).toEqual({ product_id: "P7", price_iqd: 25000, min_pieces: 6 });
    });

    it("shows a list saved on another device, but never over a change still being made here", async () => {
        const { rerender } = show(wholesale(NINE, { Envoy: 20000 }));
        openWholesale();
        rerender(maker(wholesale(TEN, { Envoy: 21000 }), products));
        expect(priceBox("Envoy").value).toBe("21,000");
        type("Fusion", 25000);
        rerender(maker(wholesale("2026-12-25T11:00:00+00:00", { Envoy: 22000 }), products));
        expect(priceBox("Envoy").value).toBe("21,000");
        // Made on the list of ten o'clock, so the database can refuse to write over the one of eleven.
        await later(800);
        expect(stoodOn).toEqual([TEN]);
    });

    it("shows the other device's list when this one's save was refused, and says why", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        save.mockRejectedValueOnce({ code: "PT409", message: "the list was saved from another device since" });
        const { rerender } = show(wholesale(NINE, { Envoy: 20000 }));
        openWholesale();
        type("Fusion", 25000);
        await later(800);
        rerender(maker(wholesale(TEN, { Envoy: 22000 }), products));
        expect(screen.getByText("priceList.elsewhere")).toBeTruthy();
        expect([priceBox("Envoy").value, priceBox("Fusion").value]).toEqual(["22,000", ""]);
        expect(save).toHaveBeenCalledTimes(1);
        type("Fusion", 25000);
        await later(800);
        expect(stoodOn).toEqual([TEN]);
        expect(screen.getByText("priceList.saved")).toBeTruthy();
    });

    it("sends the saved link to WhatsApp, and makes a first list's link when it is wanted", async () => {
        show();
        press("priceList.whatsapp");
        await later(0);
        expect(save).not.toHaveBeenCalled();
        expect(openChat.mock.calls[0][1]).toContain("https://shop.test/l/a1b2c3d4e5f6");
        cleanup();
        show({});
        press("priceList.whatsapp");
        await later(0);
        expect(save).toHaveBeenCalledTimes(1);
        expect(openChat.mock.calls[1][1]).toContain("https://shop.test/l/f1f2f3f4f5f6");
    });

    it("lets a person who can't change products send the list, not change it", () => {
        can.mockReturnValue(false);
        show();
        expect(tick("Fusion").matches(":disabled")).toBe(true);
        expect(screen.queryByRole("button", { name: "priceList.tickAll" })).toBeNull();
        expect(screen.queryByRole("button", { name: /priceList\.looks\.all/ })).toBeNull();
        expect(screen.getAllByRole("radio").every((look) => look.matches(":disabled"))).toBe(true);
        expect((screen.getByRole("button", { name: "priceList.copyLink" }) as HTMLButtonElement).disabled).toBe(false);
        cleanup();
        show({});
        expect((screen.getByRole("button", { name: "priceList.copyLink" }) as HTMLButtonElement).disabled).toBe(true);
    });
});
