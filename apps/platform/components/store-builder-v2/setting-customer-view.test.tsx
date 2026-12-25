import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyStoreConfigV2, type StoreConfigV2 } from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { STRINGS } from "@/lib/editor-i18n";
import { SettingCustomerView, type CustomerViewPart } from "./setting-customer-view";

const SOURCE = { storefrontUrl: "http://localhost:3001", slug: "shop", token: "tok" };
type Commerce = StoreConfigV2["commerce"];

const view = (part: CustomerViewPart, commerce: Commerce, token = "tok") => (
    <SettingCustomerView
        part={part}
        builder={{ config: { ...emptyStoreConfigV2(), commerce } } as UseStoreBuilderV2Return}
        source={{ ...SOURCE, token }}
    />
);

const frame = () => screen.getByTestId("customer-view-frame") as HTMLIFrameElement;

function show(part: CustomerViewPart, commerce: Commerce) {
    const { rerender } = render(view(part, commerce));
    const win = frame().contentWindow as Window;
    const post = vi.fn();
    win.postMessage = post;
    return {
        post,
        rerender,
        say: (data: object, from = "http://localhost:3001") =>
            act(() => {
                window.dispatchEvent(
                    new MessageEvent("message", { origin: from, source: win, data: { source: "schn-preview", ...data } }),
                );
            }),
    };
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const lastSpot = (post: ReturnType<typeof vi.fn>): Record<string, unknown> | undefined =>
    post.mock.calls.map(([m]) => m).filter((m) => m.type === "setting_spot").at(-1);

const code = (c: string, more: object = {}) => ({ code: c, kind: "percent", value: 10, enabled: true, ...more });
const codes = (...discounts: object[]) => ({ discounts }) as unknown as Commerce;
const fees = (rates: Record<string, number>, all = 5000) =>
    ({
        shipping: {
            default_rate: { fee_iqd: all },
            rates: Object.fromEntries(Object.entries(rates).map(([k, fee_iqd]) => [k, { fee_iqd }])),
        },
    }) as unknown as Commerce;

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
        const { post, say } = show("discount", codes(code("ONE"), code("TWO")));
        say({ type: "ready" }, "https://elsewhere.test");
        wait(200);
        expect(post).not.toHaveBeenCalled();

        say({ type: "ready" });
        wait(200);
        expect(post.mock.calls.every(([, origin]) => origin === "http://localhost:3001")).toBe(true);
        expect(post.mock.calls.map(([m]) => m.type)).toContain("commerce_update");
        expect(lastSpot(post)).toMatchObject({ part: "discount", coupon: { code: "ONE" } });

        fireEvent.click(screen.getByTestId("customer-view-pick-1"));
        wait(200);
        expect(lastSpot(post)).toMatchObject({ coupon: { code: "TWO" } });
    });

    it("follows the code or the fee being typed", () => {
        const { post, rerender, say } = show("discount", codes(code("ONE"), code("TWO")));
        say({ type: "ready" });
        rerender(view("discount", codes(code("ONE"), code("TWO", { value: 20 }))));
        wait(200);
        expect(lastSpot(post)).toMatchObject({ coupon: { code: "TWO", value: 20 } });
        // A pick by hand holds until something else is changed.
        fireEvent.click(screen.getByTestId("customer-view-pick-0"));
        wait(200);
        expect(lastSpot(post)).toMatchObject({ coupon: { code: "ONE" } });
        cleanup();

        const delivery = show("delivery", fees({ BA: 6000 }));
        delivery.say({ type: "ready" });
        wait(200);
        // Baghdad has no fee of its own: the default one shows on it.
        expect(lastSpot(delivery.post)).toMatchObject({ part: "delivery", governorate: "BG" });
        delivery.rerender(view("delivery", fees({ BA: 6500 })));
        wait(200);
        expect(lastSpot(delivery.post)).toMatchObject({ governorate: "BA" });
        delivery.rerender(view("delivery", fees({ BA: 6500 }, 4000)));
        wait(200);
        expect(lastSpot(delivery.post)).toMatchObject({ governorate: "BG" });
    });

    it("lists every governorate with a fee of its own, and none while one fee is for all", () => {
        const { post, say } = show("delivery", fees({ BA: 6000, KI: 6000, NA: 6000, SA: 7000 }));
        say({ type: "ready" });
        const pick = screen.getByTestId("customer-view-pick") as HTMLSelectElement;
        expect([...pick.options].map((o) => o.value).sort()).toEqual(["BA", "BG", "KI", "NA", "SA"]);
        fireEvent.change(pick, { target: { value: "SA" } });
        wait(200);
        expect(lastSpot(post)).toMatchObject({ governorate: "SA" });
        cleanup();

        show("delivery", fees({}));
        expect(screen.queryByTestId("customer-view-pick")).toBeNull();
        expect(screen.queryByTestId("customer-view-pick-BG")).toBeNull();
    });

    it("covers the phone until the line has been looked for, then says why it is not there", () => {
        const { say } = show("points", { loyalty: { enabled: false } } as unknown as Commerce);
        say({ type: "ready" });
        expect(screen.getByTestId("customer-view-cover")).toBeTruthy();
        say({ type: "part_shown", shown: false });
        expect(screen.queryByTestId("customer-view-cover")).toBeNull();
        expect(screen.getByTestId("customer-view-missing").textContent).toBe(STRINGS.customer_view.points_off.en);
        say({ type: "part_shown", shown: true });
        expect(screen.queryByTestId("customer-view-missing")).toBeNull();
    });

    it("tells a code that is not running from one that takes nothing off", () => {
        const reason = (...all: object[]): string | null => {
            const { say } = show("discount", codes(...all));
            say({ type: "part_shown", shown: false });
            const text = screen.getByTestId("customer-view-missing").textContent;
            cleanup();
            return text;
        };
        const S = STRINGS.customer_view;
        expect(reason()).toBe(S.codes_none.en);
        expect(reason(code("OFF", { enabled: false }))).toBe(S.codes_none.en);
        expect(reason(code("PAST", { ends_iso: "2020-01-01T00:00:00Z" }))).toBe(S.code_inactive.en);
        expect(reason(code("BIG", { min_subtotal_iqd: 900_000 }))).toBe(S.code_low.en);
    });

    it("keeps its page when the pass is renewed, and tries again with the newest", () => {
        const { rerender } = show("points", {});
        expect(frame().src).toContain("token=tok");
        rerender(view("points", {}, "newer"));
        expect(frame().src).toContain("token=tok");
        wait(20_000);
        fireEvent.click(screen.getByRole("button", { name: STRINGS.customer_view.retry.en }));
        expect(frame().src).toContain("token=newer");
        expect(screen.queryByRole("button", { name: STRINGS.customer_view.retry.en })).toBeNull();
    });
});
