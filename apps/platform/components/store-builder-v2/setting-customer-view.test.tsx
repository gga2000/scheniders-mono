import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyStoreConfigV2, type StoreConfigV2 } from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { SettingCustomerView, type CustomerViewPart } from "./setting-customer-view";

const SOURCE = { storefrontUrl: "http://localhost:3001", slug: "shop", token: "tok" };

function show(part: CustomerViewPart, commerce: StoreConfigV2["commerce"]): { post: ReturnType<typeof vi.fn>; say: (data: object, from?: string) => void } {
    const builder = { config: { ...emptyStoreConfigV2(), commerce } } as UseStoreBuilderV2Return;
    render(<SettingCustomerView part={part} builder={builder} source={SOURCE} />);
    const win = (screen.getByTestId("customer-view-frame") as HTMLIFrameElement).contentWindow as Window;
    const post = vi.fn();
    win.postMessage = post;
    return {
        post,
        say: (data, from = "http://localhost:3001") =>
            act(() => {
                window.dispatchEvent(
                    new MessageEvent("message", { origin: from, source: win, data: { source: "schn-preview", ...data } }),
                );
            }),
    };
}
const lastSpot = (post: ReturnType<typeof vi.fn>): Record<string, unknown> | undefined =>
    post.mock.calls.map(([m]) => m).filter((m) => m.type === "setting_spot").at(-1);

const code = (c: string) => ({ code: c, type: "percent", value: 10, enabled: true });

describe("SettingCustomerView", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    });
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("sends the unsaved settings once the store answers, and only to the store", () => {
        const commerce = { discounts: [code("ONE"), code("TWO")] } as unknown as StoreConfigV2["commerce"];
        const { post, say } = show("discount", commerce);
        say({ type: "ready" }, "https://elsewhere.test");
        act(() => void vi.advanceTimersByTime(200));
        expect(post).not.toHaveBeenCalled();

        say({ type: "ready" });
        act(() => void vi.advanceTimersByTime(200));
        expect(post.mock.calls.every(([, origin]) => origin === "http://localhost:3001")).toBe(true);
        expect(post.mock.calls.map(([m]) => m.type)).toContain("commerce_update");
        expect(lastSpot(post)).toMatchObject({ part: "discount", coupon: { code: "ONE" } });

        fireEvent.click(screen.getByTestId("customer-view-pick-two"));
        act(() => void vi.advanceTimersByTime(200));
        expect(lastSpot(post)).toMatchObject({ coupon: { code: "TWO" } });
    });

    it("tries the governorates that have a fee of their own", () => {
        const commerce = { shipping: { rates: { BS: { fee_iqd: 6000 } } } } as unknown as StoreConfigV2["commerce"];
        const { post, say } = show("delivery", commerce);
        say({ type: "ready" });
        fireEvent.click(screen.getByTestId("customer-view-pick-BS"));
        act(() => void vi.advanceTimersByTime(200));
        expect(lastSpot(post)).toMatchObject({ part: "delivery", governorate: "BS" });
    });

    it("says why the line is not on the page", () => {
        const { say } = show("points", { loyalty: { enabled: false } } as unknown as StoreConfigV2["commerce"]);
        say({ type: "ready" });
        expect(screen.queryByTestId("customer-view-missing")).toBeNull();
        say({ type: "part_shown", shown: false });
        expect(screen.getByTestId("customer-view-missing")).toBeTruthy();
        say({ type: "part_shown", shown: true });
        expect(screen.queryByTestId("customer-view-missing")).toBeNull();
    });
});
