/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { GuidePhases } from "@/lib/merchant-guide/progress";
import { GuideAfterBasics } from "./guide-after-basics";

const TENANT = "11111111-1111-4111-8111-111111111111";

interface DailyArgs {
    done: { order: boolean };
    loading: boolean;
}

const hoisted = vi.hoisted(() => ({
    /** The billing count: accepted real orders only. */
    accepted: { data: 0 as number | undefined, isPending: false },
    waiting: vi.fn(async (): Promise<boolean> => false),
    daily: [] as DailyArgs[],
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/orders", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/use-billing", () => ({ useTrialOrderCount: () => hoisted.accepted }));
vi.mock("@/hooks/use-meta-ads", () => ({ useMetaAdsConnection: () => ({ data: null }) }));
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => ({ connected: false, checked: true, failed: false }) }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: null }) }));
vi.mock("@/lib/order-ring", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/order-ring")>()),
    hasStoreOrder: hoisted.waiting,
}));
vi.mock("./use-merchant-guide-data", () => ({ usePracticeOrderActions: () => ({ start: vi.fn(), starting: false }) }));
vi.mock("./daily/use-daily-steps", () => ({
    useDailySteps: (args: DailyArgs) => {
        hoisted.daily.push(args);
        return { view: null, shop: undefined, card: null, waiting: false, markShared: vi.fn(), recheck: vi.fn(), open: vi.fn(), close: vi.fn() };
    },
}));
vi.mock("./guide-first-order", () => ({ GuideFirstOrder: () => <div data-testid="practice" /> }));
vi.mock("./guide-list", () => ({ GuideList: () => <div data-testid="guide-list" /> }));

beforeEach(() => {
    hoisted.accepted = { data: 0, isPending: false };
    hoisted.waiting.mockReset();
    hoisted.daily = [];
});
afterEach(cleanup);

function renderGuide(phases: GuidePhases = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
        <QueryClientProvider client={client}>
            <GuideAfterBasics
                tenantId={TENANT}
                userId="user-1"
                openedAt="2026-12-24T09:00:00.000Z"
                answers={{}}
                phases={phases}
                locale="en"
                soundOn={false}
                onToggleSound={() => {}}
                pillLeft={16}
                onPhases={() => {}}
                saving={false}
            />
        </QueryClientProvider>,
    );
}

const lastDaily = (): DailyArgs | undefined => hoisted.daily.at(-1);

describe("GuideAfterBasics: a shopper's real order comes before the practice", () => {
    it("offers the practice on Orders while no real order has come in", async () => {
        hoisted.waiting.mockResolvedValue(false);
        renderGuide();
        expect(await screen.findByTestId("practice")).toBeTruthy();
        expect(hoisted.waiting).toHaveBeenCalledWith(expect.anything(), TENANT);
        expect(lastDaily()).toMatchObject({ done: { order: false }, loading: false });
    });

    it("offers no practice over a shopper's order waiting on Orders, and the day's order step counts as done", async () => {
        hoisted.waiting.mockResolvedValue(true);
        renderGuide();
        await waitFor(() => expect(lastDaily()).toMatchObject({ done: { order: true }, loading: false }));
        expect(screen.queryByTestId("practice")).toBeNull();
        expect(screen.getByTestId("guide-list")).toBeTruthy();
    });

    it("offers nothing about the first order until the waiting order is known", () => {
        hoisted.waiting.mockReturnValue(new Promise<boolean>(() => {}));
        renderGuide();
        expect(screen.queryByTestId("practice")).toBeNull();
        expect(lastDaily()).toMatchObject({ loading: true });
    });

    it("counts an accepted order without asking for a waiting one", () => {
        hoisted.accepted = { data: 2, isPending: false };
        renderGuide();
        expect(screen.queryByTestId("practice")).toBeNull();
        expect(hoisted.waiting).not.toHaveBeenCalled();
        expect(lastDaily()).toMatchObject({ done: { order: true }, loading: false });
    });

    it("keeps a practice the owner already started, whatever came in since", async () => {
        hoisted.waiting.mockResolvedValue(true);
        renderGuide({ first_order: { started_at: "2026-12-25T08:00:00.000Z", seen: [] } });
        expect(screen.getByTestId("practice")).toBeTruthy();
    });

    it("asks nothing once the practice is finished", () => {
        renderGuide({ first_order: { started_at: "2026-12-24T08:00:00.000Z", done_at: "2026-12-24T08:10:00.000Z" } });
        expect(hoisted.waiting).not.toHaveBeenCalled();
        expect(lastDaily()).toMatchObject({ done: { order: true }, loading: false });
    });
});
