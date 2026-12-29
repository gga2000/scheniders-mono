import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useShopWalk, type ShopPlaces } from "./use-shop-walk";

afterEach(cleanup);

const CART: ShopPlaces = { home: "/", product: "/products/heels", order: "/checkout" };
const ONE_PRODUCT: ShopPlaces = { home: "/", product: "/products/oud", order: null };
const EMPTY: ShopPlaces = { home: "/", product: null, order: null };

const walkIn = () => renderHook(({ shop, places }) => useShopWalk(shop, places), { initialProps: { shop: "a", places: CART } });
const at = ({ current: { place, path } }: ReturnType<typeof walkIn>["result"]) => ({ place, path });

describe("walking from one shop to the next", () => {
    it("lands on the same kind of page, or on the front page where there is none", () => {
        const { result, rerender } = walkIn();
        act(() => result.current.go("product"));
        rerender({ shop: "b", places: ONE_PRODUCT });
        expect(at(result)).toEqual({ place: "product", path: "/products/oud" });
        rerender({ shop: "c", places: EMPTY });
        expect(at(result)).toEqual({ place: "home", path: "/" });
        // Back in a shop that has one: they left on a product.
        rerender({ shop: "b", places: ONE_PRODUCT });
        expect(at(result)).toEqual({ place: "product", path: "/products/oud" });
    });

    it("knows the page a merchant walked to by themself, and opens nothing again for it", () => {
        const { result } = walkIn();
        act(() => result.current.go("product"));
        const { count } = result.current;
        act(() => result.current.at("/products/sandals"));
        expect(at(result)).toEqual({ place: "product", path: "/products/sandals" });
        act(() => result.current.at("/cart"));
        expect(at(result)).toEqual({ place: "order", path: "/cart" });
        act(() => result.current.at("/products"));
        expect(at(result)).toEqual({ place: null, path: "/products" });
        expect(result.current.count).toBe(count);
        // A button is asked for on purpose, even for the page they are on.
        act(() => result.current.go("home"));
        expect(result.current.count).toBe(count + 1);
    });
});
