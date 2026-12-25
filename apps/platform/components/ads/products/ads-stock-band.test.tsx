import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { AdLowStock } from "@/lib/ads-products";

const low = vi.hoisted((): { data: AdLowStock[] | undefined } => ({ data: undefined }));
vi.mock("@/hooks/use-ad-products", () => ({ useAdsLowStock: () => low }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ language: "en", t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ").replace(/[\u2068\u2069]/g, "")}` : k) }),
    useTextDir: () => "ltr",
}));

import { AdsStockBand } from "./ads-stock-band";

const product = (over: Partial<AdLowStock>): AdLowStock => ({ productId: "p", name: "Oud", imageUrl: null, pieces: 6, closed: false, daysLeft: 2, adIds: ["11", "12"], coming: 0, comingOn: null, unit: { sell_unit: null, unit_step: null }, ...over });
const show = (...rows: AdLowStock[]) => {
    low.data = rows;
    return render(<AdsStockBand today="2026-12-24" adAccountId="555" />);
};
afterEach(cleanup);

it("says how many pieces are left and how long they last, and opens those very ads", () => {
    show(product({}));
    expect(screen.getByText("adsPage.stock.low Oud 6")).toBeTruthy();
    expect(screen.getByText("adsPage.stock.ends 2")).toBeTruthy();
    const meta = new URL(screen.getByText("adsPage.stock.openAd").closest("a")?.href ?? "");
    expect([meta.host, meta.searchParams.get("act"), meta.searchParams.get("selected_ad_ids")]).toEqual(["adsmanager.facebook.com", "555", "11,12"]);
    expect(screen.getByText("adsPage.stock.order").closest("a")?.getAttribute("href")).toBe("/products?tab=stock&part=order");
});

it("with none left the store still takes orders, and it says what is on the way", () => {
    show(product({ pieces: 0, daysLeft: 0, coming: 60, comingOn: "2026-12-28" }));
    expect(screen.getByText("adsPage.stock.out Oud")).toBeTruthy();
    expect(screen.getByText("adsPage.stock.outSells adsPage.stock.coming 60 28/12")).toBeTruthy();
});

it("the money is wasted only when the store shows it as sold out, and the button opens that switch", () => {
    show(product({ pieces: 0, closed: true, daysLeft: 0 }));
    expect(screen.getByText("adsPage.stock.closed Oud")).toBeTruthy();
    expect(screen.getByText("adsPage.stock.wasted")).toBeTruthy();
    expect(screen.queryByText("adsPage.stock.order")).toBeNull();
    expect(screen.getByText("adsPage.stock.openProduct").closest("a")?.getAttribute("href")).toBe("/products/p/edit");
});

it("says goods sold by weight in kilos, never as pieces", () => {
    show(product({ pieces: 6, coming: 40, unit: { sell_unit: "kg", unit_step: 0.25 } }));
    expect(screen.getByText("adsPage.stock.lowAmount Oud 1.5 kg")).toBeTruthy();
    expect(screen.getByText("adsPage.stock.ends 2 adsPage.stock.comingAmountNoDate 10 kg")).toBeTruthy();
});

it("keeps to three lines and counts the rest", () => {
    show(...["a", "b", "c", "d", "e"].map((id) => product({ productId: id, name: id })));
    expect(within(screen.getByTestId("ads-low-stock")).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("adsPage.stock.more 2")).toBeTruthy();
});

it("is not there while the stock is fine", () => {
    expect(show().container.firstChild).toBeNull();
});
