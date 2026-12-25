/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { hasEq, recorded, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";
import { SOUND_URLS } from "@/lib/notification-chime";
import { GuideOrderArrived } from "./guide-order-arrived";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
// The card has its own tests; here it only has to be handed the order that came in.
vi.mock("@/components/first-run/scenes/order-picture", () => ({
    OrderPicture: ({ order }: { order: { customer_name: string } }) => <div data-testid="card">{order.customer_name}</div>,
}));
vi.mock("@scheniders/ui/use-element-size", () => ({ useElementSize: () => [() => undefined, { width: 800, height: 200 }] }));

const TENANT = "11111111-1111-4111-8111-111111111111";
const ORDER = { id: "o1", tenant_id: TENANT, customer_name: "Noor" };
const bell = vi.hoisted(() => ({ rang: false }));
vi.mock("@/hooks/use-notification-chime", () => ({ rangWithin: () => bell.rang }));

const play = vi.fn<(url: string) => Promise<void>>();

beforeEach(() => {
    resetRecording();
    bell.rang = false;
    play.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion"), media: query, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList);
    vi.stubGlobal("Audio", class {
        constructor(private url: string) {}
        play = () => play(this.url);
    });
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

function show(soundOn: boolean) {
    const onNext = vi.fn();
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
            <GuideOrderArrived tenantId={TENANT} orderId="o1" soundOn={soundOn} onNext={onNext} />
        </QueryClientProvider>,
    );
    return onNext;
}

describe("GuideOrderArrived: the merchant's own order lands like a real one", () => {
    it("reads that one order of this shop, draws its card and rings once", async () => {
        respond(() => ({ data: ORDER, error: null }));
        const onNext = show(true);
        expect((await screen.findByTestId("card")).textContent).toBe("Noor");
        expect(recorded).toHaveLength(1);
        expect(recorded[0]?.target).toBe("orders");
        expect(hasEq(recorded[0]!, "tenant_id", TENANT)).toBe(true);
        expect(hasEq(recorded[0]!, "id", "o1")).toBe(true);
        expect(play.mock.calls).toEqual([[SOUND_URLS.newOrder]]);
        fireEvent.click(screen.getByTestId("merchant-guide-arrived-next"));
        expect(onNext).toHaveBeenCalledTimes(1);
    });

    it("stays quiet when the guide's sound is off", async () => {
        respond(() => ({ data: ORDER, error: null }));
        show(false);
        await screen.findByTestId("card");
        expect(play).not.toHaveBeenCalled();
    });

    it("does not ring again right after the app's own bell rang for the order", async () => {
        bell.rang = true;
        respond(() => ({ data: ORDER, error: null }));
        show(true);
        await screen.findByTestId("card");
        expect(play).not.toHaveBeenCalled();
    });

    it("carries on by itself when the order can't be read", async () => {
        respond(() => ({ data: null, error: new Error("offline") }));
        const onNext = show(true);
        await waitFor(() => expect(onNext).toHaveBeenCalled());
        expect(screen.queryByTestId("merchant-guide-arrived")).toBeNull();
        expect(play).not.toHaveBeenCalled();
    });
});
