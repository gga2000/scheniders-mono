// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { PhotoResult } from "@/lib/product-photos/results";
import { SoldNews } from "./sold-news";
import { SoldPage } from "./sold-page";

vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a> }));

const none = { seen: 0, bought: 0 };
const more: PhotoResult = {
    id: "r1", product_id: "p1", old_url: "https://shop.test/old.jpg", new_url: "https://shop.test/new.jpg", started_at: "2026-12-01T00:00:00Z", in_use: true, test_started_at: null, test_ended_at: null, winner: null,
    before: { seen: 860, bought: 17 }, after: { seen: 412, bought: 21 }, test_old: none, test_new: none,
};
const less: PhotoResult = { ...more, before: more.after, after: more.before };
const decide = vi.fn(async () => undefined);
const [onMany, onMake, onBack] = [vi.fn(), vi.fn(), vi.fn()];
const open = (result: PhotoResult) => render(<LanguageProvider><SoldPage result={result} name="لوشن دجلة" decide={decide} onMany={onMany} onMake={onMake} onBack={onBack} /></LanguageProvider>);
const button = (name: string | RegExp) => screen.queryByRole("button", { name });

beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    window.localStorage.clear();
});
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

describe("did the new photo sell more", () => {
    it("shows a win with both numbers, and leads to the other products", () => {
        open(more);
        expect(screen.getByTestId("sold-more").textContent).toMatch(/2.*5\.1/);
        expect(document.body.textContent).toContain("21 طلب من 412 زائر");
        fireEvent.click(button("سوّي نفسها لباقي منتجاتك") ?? document.body);
        expect(onMany).toHaveBeenCalledOnce();
    });

    it("says a loss plainly, and brings the old photo back with one tap", async () => {
        open(less);
        expect(screen.getByTestId("sold-less").textContent).toContain("هالمرة صورتك أحسن");
        fireEvent.click(button("رجّع صورتي، بلا فلوس") ?? document.body);
        await waitFor(() => expect(onBack).toHaveBeenCalledOnce());
        expect(decide).toHaveBeenCalledWith(less, "back");
    });

    it("offers no way back where the fair test brought the old photo back already", () => {
        open({ ...less, in_use: false, winner: "old", test_started_at: more.started_at, test_ended_at: more.started_at, test_old: { seen: 200, bought: 20 }, test_new: { seen: 200, bought: 5 } });
        expect(button("رجّع صورتي، بلا فلوس")).toBeNull();
        expect(document.body.textContent).toContain("رجّعنا صورتك للمتجر.");
        expect(button("جرّب الصورتين")).toBeNull();
    });

    it("starts a fair test where there is nobody to compare with, and stops one that runs", async () => {
        const { unmount } = open({ ...more, before: none });
        fireEvent.click(button("جرّب الصورتين") ?? document.body);
        await waitFor(() => expect(decide).toHaveBeenCalledWith(expect.anything(), "test"));
        unmount();
        open({ ...more, test_started_at: new Date().toISOString(), test_old: { seen: 219, bought: 5 }, test_new: { seen: 226, bought: 11 } });
        expect(screen.getByTestId("sold-test").textContent).toMatch(/11.*الجديدة كدّام.*5/);
        fireEvent.click(button("وقّف التجربة") ?? document.body);
        await waitFor(() => expect(decide).toHaveBeenLastCalledWith(expect.anything(), "stop"));
    });
});

describe("the news on the photo page", () => {
    const news = (results: PhotoResult[]) => render(<LanguageProvider><SoldNews results={results} names={new Map([["p1", "لوشن دجلة"]])} onOpen={onBack} /></LanguageProvider>);

    it("is told once, and again when it changes", () => {
        const { unmount } = news([more]);
        expect(screen.getByTestId("sold-news").textContent).toContain("5.1 طلبات من كل 100 زائر، جانت 2");
        fireEvent.click(button("سدّ") ?? document.body);
        expect(screen.queryByTestId("sold-news")).toBeNull();
        unmount();
        const again = news([more]);
        expect(screen.queryByTestId("sold-news")).toBeNull();
        again.unmount();
        news([less]);
        expect(screen.getByTestId("sold-news").textContent).toContain("هالمرة صورتك أحسن");
    });

    it("says nothing while it still counts", () => {
        news([{ ...more, after: { seen: 40, bought: 3 } }]);
        expect(screen.queryByTestId("sold-news")).toBeNull();
    });
});
