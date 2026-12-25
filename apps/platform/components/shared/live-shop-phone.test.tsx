import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LiveShopPhone } from "./live-shop-phone";

afterEach(cleanup);

const phone = (url: string) => <LiveShopPhone url={url} name="Dijla" title="shop" width={214} />;

describe("LiveShopPhone", () => {
    it("opens another address in a frame of its own: a frame sent on would leave a step in the browser's Back", () => {
        const { rerender } = render(phone("https://dijla.shops.test/"));
        const before = screen.getByTitle("shop");
        fireEvent.load(before);
        expect(screen.queryByText("Dijla")).toBeNull();

        rerender(phone("https://dijla.shops.test/?fresh=1"));
        const after = screen.getByTitle("shop");
        expect(after).not.toBe(before);
        expect(before.isConnected).toBe(false);
        // The shop's name stands there again until the new page has loaded.
        expect(screen.getByText("Dijla")).toBeTruthy();
    });
});
