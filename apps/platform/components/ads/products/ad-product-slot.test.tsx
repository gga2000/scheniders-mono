import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { OfferProduct } from "@/lib/offers/offers-view";
import type { AdsRow } from "../page/ads-rows";
import type { AdsAndProducts, RowProduct } from "./use-ads-and-products";

const link = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ language: "en", t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k) }),
    useTextDir: () => "ltr",
}));

import { AdGuessStrip } from "./ad-guess-strip";
import { AdLimitLine } from "./ad-limit-line";
import { AdProductSlot } from "./ad-product-slot";

const oud = { id: "oud", name: "Oud Royal 100ml", short_name: "Oud", image_url: null, price: 30000, cost: 9000 } as OfferProduct;
const musk = { id: "musk", name: "Musk", image_url: null, price: 20000, cost: 5000 } as OfferProduct;
const row = { id: "ad-1", name: "Video 1", above: ["set-1", "camp-1"], under: [] } as unknown as AdsRow;
const known = (over: Partial<AdsAndProducts> = {}): AdsAndProducts => ({
    products: [oud, musk],
    of: () => unknown,
    guesses: [],
    link,
    linking: false,
    ...over,
});
const unknown: RowProduct = { sells: { kind: "unknown" }, product: null, guessed: false, limit: null, reading: null };
const guessed: RowProduct = { ...unknown, product: oud, guessed: true };
const named: RowProduct = { ...unknown, sells: { kind: "product", productId: "oud", own: true }, product: oud };

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it("opens the shop's products for an ad nobody named, and saves the pick on that ad alone", () => {
    render(<AdProductSlot row={row} answer={unknown} known={known()} />);
    fireEvent.click(screen.getByText("adsPage.product.pick"));
    fireEvent.click(within(screen.getByTestId("offers-product-search")).getByText("Musk"));
    expect(link).toHaveBeenLastCalledWith([{ id: "ad-1", sells: "product", productId: "musk" }]);
});

it("saves a guess with one tick, and a named ad has nothing to tick", () => {
    const { rerender } = render(<AdProductSlot row={row} answer={guessed} known={known()} />);
    fireEvent.click(screen.getByTestId("ad-confirm-ad-1"));
    expect(link).toHaveBeenLastCalledWith([{ id: "ad-1", sells: "product", productId: "oud" }]);
    rerender(<AdProductSlot row={row} answer={named} known={known()} />);
    expect(screen.queryByTestId("ad-confirm-ad-1")).toBeNull();
    expect(screen.getByText("Oud")).toBeTruthy();
});

it("lets an ad sell the whole store, and takes back only its own name", () => {
    const { rerender } = render(<AdProductSlot row={row} answer={named} known={known()} />);
    fireEvent.click(screen.getByTestId("ad-product-ad-1"));
    fireEvent.click(screen.getByText("adsPage.product.clear"));
    expect(link).toHaveBeenLastCalledWith([{ id: "ad-1", sells: "nothing" }]);

    rerender(<AdProductSlot row={row} answer={{ ...named, sells: { kind: "product", productId: "oud", own: false } }} known={known()} />);
    fireEvent.click(screen.getByTestId("ad-product-ad-1"));
    expect(screen.queryByText("adsPage.product.clear")).toBeNull();
    fireEvent.click(screen.getByText("adsPage.product.storePick"));
    expect(link).toHaveBeenLastCalledWith([{ id: "ad-1", sells: "store" }]);
});

it("only shows the product to someone who may not change it", () => {
    render(<AdProductSlot row={row} answer={guessed} known={known({ link: null })} />);
    expect(screen.getByText("Oud")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
});

it("names every guess in one press, and stays away when there is none", () => {
    const guesses = [
        { id: "camp-1", productId: "oud" },
        { id: "ad-9", productId: "musk" },
    ];
    const { container, rerender } = render(<AdGuessStrip known={known({ guesses })} />);
    expect(screen.getByText("adsPage.guess.title 2")).toBeTruthy();
    fireEvent.click(screen.getByTestId("ad-guesses-confirm"));
    expect(link).toHaveBeenLastCalledWith([
        { id: "camp-1", sells: "product", productId: "oud" },
        { id: "ad-9", sells: "product", productId: "musk" },
    ]);
    rerender(<AdGuessStrip known={known()} />);
    expect(container.firstChild).toBeNull();
});

it("says the limit, asks for a missing cost, and never draws a bar for a product with no room", () => {
    const from = { ended: 230, paid: 168, refused: 33, cancelled: 29, uncosted: 0, kept: 3_358_000, productId: "oud" };
    const { rerender } = render(<AdLimitLine answer={{ ...named, limit: { kind: "measured", amount: 14600, from }, reading: { cost: 10000, verdict: "winning" } }} />);
    expect(screen.getByText("adsPage.limit.is 14,600")).toBeTruthy();
    rerender(<AdLimitLine answer={{ ...named, limit: { kind: "measured", amount: -400, from }, reading: { cost: 10000, verdict: "losing" } }} />);
    expect(screen.getByText("adsPage.limit.none")).toBeTruthy();
    expect(screen.queryByText(/adsPage.limit.is/)).toBeNull();
    rerender(<AdLimitLine answer={{ ...named, limit: { kind: "noCost" } }} />);
    expect(screen.getByText("adsPage.limit.noCost").getAttribute("href")).toBe("/products/oud/edit");
});
