/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ORDER_WALK, type FirstOrderRecord, type PracticeOrder } from "@/lib/merchant-guide/first-order";
import { GuideFirstOrder } from "./guide-first-order";
import { STAGE_COLOR } from "./parcel-stage";

// The guide's words load with its own chunk; here a button reads as its key.
const NEXT = "guide.next";
const PRACTICE: PracticeOrder[] = [{ id: "p1", status: "new", print_count: 0, source: null, version: 1 }];

vi.mock("next/navigation", () => ({ usePathname: () => "/orders", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/use-auto-send", () => ({ useAutoSend: () => ({ enabled: false, isLoading: false, isToggling: false, toggle: vi.fn() }) }));
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => ({ connected: false, checked: true, failed: false }) }));
vi.mock("@/hooks/use-dispatch-courier", () => ({ useDispatchCourier: () => ({ courier: "other" }), shipsWithPrime: () => false }));
vi.mock("@tanstack/react-query", async (original) => ({ ...(await original<typeof import("@tanstack/react-query")>()), useIsMutating: () => 0 }));
vi.mock("./use-merchant-guide-data", () => ({
    usePracticeOrders: () => ({ data: PRACTICE, isSuccess: true }),
    usePracticeOrderActions: () => ({ start: vi.fn(), end: vi.fn(), starting: false, ending: false }),
    useStoreOrderLink: () => ({ data: "https://shop.example", isError: false }),
}));
vi.mock("./use-guide-voice", () => ({ useGuideVoice: () => ({ text: "", words: [], spoken: 0, speaking: false }) }));

const onPatch = vi.fn<(patch: FirstOrderRecord) => void>();

function show(seen: FirstOrderRecord["seen"] = []) {
    return render(
        <GuideFirstOrder tenantId="t1" record={{ started_at: "2026-12-24T10:00:00Z", seen }} locale="en" soundOn={false} onToggleSound={() => undefined} pillLeft={0} onPatch={onPatch} />,
    );
}
const stop = () => screen.getByTestId("parcel-climb").dataset.stop;
/** The walk goes back into the status tabs, then it is gone. */
const closed = () => waitFor(() => expect(screen.queryByTestId("parcel-climb")).toBeNull());
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
    onPatch.mockReset();
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it("every stage has a colour of its own", () => {
    expect(new Set(ORDER_WALK.map((stage) => STAGE_COLOR[stage])).size).toBe(ORDER_WALK.length);
});

describe("the parcel on «what each status means»", () => {
    it("moves one stop for each press, and only then offers Next", () => {
        show();
        expect(stop()).toBe("new");
        for (const [i, next] of ORDER_WALK.slice(1).entries()) {
            expect(screen.queryByRole("button", { name: NEXT })).toBeNull();
            press(`guide.fo.walk.${ORDER_WALK[i]}.go`);
            expect(stop()).toBe(next);
        }
        expect(onPatch).not.toHaveBeenCalled();
        press(NEXT);
        expect(onPatch).toHaveBeenCalledWith({ seen: ["statuses"] });
    });

    it("can be skipped at any stop", () => {
        show();
        press("guide.fo.walk.new.go");
        fireEvent.click(screen.getByTestId("merchant-guide-later"));
        expect(onPatch).toHaveBeenCalledWith({ seen: ["statuses"] });
    });

    it("shows a stage already reached again, and never one ahead", () => {
        show();
        press("guide.fo.walk.new.go");
        press("guide.fo.walk.confirmed.go");
        expect(screen.getByRole("button", { name: "guide.fo.walk.packedName" })).toHaveProperty("disabled", true);
        press("orders.status.new");
        expect(stop()).toBe("new");
        expect(screen.getByRole("button", { name: "orders.status.confirmed" })).toHaveProperty("disabled", true);
    });

    it("comes back from the corner on the stage it was put away on", async () => {
        show();
        press("guide.fo.walk.new.go");
        press("guide.minimize");
        await closed();
        fireEvent.click(screen.getByTestId("merchant-guide-pill"));
        expect(stop()).toBe("confirmed");
        expect(onPatch).not.toHaveBeenCalled();
    });

    it("stands at the end when a finished stop is read again", async () => {
        show(["statuses"]);
        expect(screen.queryByTestId("parcel-climb")).toBeNull();
        fireEvent.click(screen.getByTestId("merchant-guide-back"));
        expect(stop()).toBe("completed");
        press(NEXT);
        await closed();
        expect(onPatch).not.toHaveBeenCalled();
    });
});
