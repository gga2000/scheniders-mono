// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { baghdadDayKey } from "@/lib/order-window";

const DAY_MS = 24 * 60 * 60 * 1000;
const { state } = vi.hoisted(() => ({
    state: {
        pathname: "/orders",
        tenant: {} as Record<string, unknown>,
        events: [] as { event: string; created_at: string }[],
        eventsFail: false,
        products: [] as { image_url: string }[],
        written: [] as string[],
        filters: [] as string[],
    },
}));

vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: state.tenant }) }));
vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/supabase", () => {
    const answer = (table: string): unknown => {
        if (table === "merchant_guide_events") return state.eventsFail ? { data: null, error: new Error("no") } : { data: state.events, error: null };
        if (table === "products") return { data: state.products, error: null };
        if (table === "tenants") return { data: { shipping: null }, error: null };
        return { count: 0, error: null };
    };
    const query = (table: string): unknown => {
        const chain: Record<string, unknown> = {};
        for (const step of ["select", "gt", "not", "neq", "order", "limit", "single"]) chain[step] = () => chain;
        chain.eq = (column: string, value: unknown) => {
            state.filters.push(`${table}.${column}=${String(value)}`);
            return chain;
        };
        chain.then = (ok: (value: unknown) => unknown) => Promise.resolve(answer(table)).then(ok);
        chain.upsert = (rows: { event: string }[]) => {
            state.written.push(...rows.map((row) => row.event));
            return Promise.resolve({ error: null });
        };
        return chain;
    };
    return { supabase: { from: query } };
});

import { useDailyVisit } from "./daily-store";
import { useDailySteps } from "./use-daily-steps";

type Input = Parameters<typeof useDailySteps>[0];
const YESTERDAY = new Date(Date.now() - DAY_MS).toISOString();
const input = (over: Partial<Input> = {}): Input => ({
    enabled: true,
    tenantId: "t1",
    userId: "u1",
    openedAt: YESTERDAY,
    done: { order: false, delivery: false, look: false },
    loading: false,
    busy: false,
    ...over,
});

function run(over: Partial<Input> = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return renderHook((props: Input) => useDailySteps(props), { wrapper, initialProps: input(over) });
}
const soon = { timeout: 3000 };

beforeEach(() => {
    Object.assign(state, {
        pathname: "/orders",
        tenant: { status: "trial", plan: "team", is_demo: false, trial_ends_at: new Date(Date.now() + 5 * DAY_MS).toISOString() },
        events: [],
        eventsFail: false,
        products: [],
        written: [],
        filters: [],
    });
    localStorage.clear();
    useDailyVisit.setState({ tenantId: null, seenOpen: new Set(), finished: null, askedDay: null, opened: false });
});
afterEach(cleanup);

describe("the day's step", () => {
    it("comes up over a calm page, and stays closed for the day after «بعدين»", async () => {
        const { result } = run();
        // Nothing rings yet, so the ring for new orders comes first, right after the shop opened.
        await waitFor(() => expect(result.current.card).toEqual({ kind: "ask", step: "ring" }), soon);
        expect(result.current.waiting).toBe(true);
        act(() => result.current.close());
        expect(result.current.card).toBeNull();
        expect(localStorage.getItem("fermiDayStep:t1")).toBe(baghdadDayKey());
    });

    it("reads the shop for this tenant only", async () => {
        const { result } = run();
        await waitFor(() => expect(result.current.view).not.toBeNull());
        for (const table of ["products.tenant_id", "tenants.id", "chat_push_subscriptions.tenant_id", "app_devices.tenant_id"]) {
            expect(state.filters).toContain(`${table}=t1`);
        }
    });

    it("waits for tomorrow when a step was done today", async () => {
        const { result } = run({ openedAt: new Date().toISOString() });
        await waitFor(() => expect(result.current.view?.doneToday).toBe(true));
        expect(result.current.waiting).toBe(false);
        expect(result.current.card).toBeNull();
    });

    it("shows a finished step's moment once, writes it down, and goes on to the next when asked", async () => {
        const { result, rerender } = run();
        await waitFor(() => expect(result.current.view?.next).toBe("ring"));
        rerender(input({ done: { order: true, delivery: false, look: false } }));
        await waitFor(() => expect(result.current.card).toEqual({ kind: "finished", step: "order" }));
        expect(result.current.view?.streak).toBe(2);
        await waitFor(() => expect(state.written).toEqual(["day_order_done"]));
        act(() => result.current.open());
        expect(result.current.card).toEqual({ kind: "ask", step: "ring" });
    });

    it("takes sharing from the copy itself", async () => {
        const { result } = run();
        await waitFor(() => expect(result.current.view).not.toBeNull());
        act(() => result.current.markShared());
        await waitFor(() => expect(result.current.card).toEqual({ kind: "finished", step: "share" }));
    });
});

describe("stays out of the way", () => {
    it.each([
        ["a paying shop", { status: "active" }],
        ["the demo shop", { is_demo: true }],
        ["a trial that ran out", { trial_ends_at: YESTERDAY }],
    ])("of %s", async (_name, tenant) => {
        Object.assign(state.tenant, tenant);
        const { result } = run();
        await new Promise((done) => setTimeout(done, 50));
        expect(result.current).toMatchObject({ view: null, card: null, waiting: false });
    });

    it("of a page where something is being made, and of a walk in progress", async () => {
        state.pathname = "/products/new";
        const { result } = run();
        await waitFor(() => expect(result.current.view).not.toBeNull());
        expect(result.current.waiting).toBe(false);
        state.pathname = "/orders";
        const busy = run({ busy: true });
        await waitFor(() => expect(busy.result.current.view).not.toBeNull());
        expect(busy.result.current).toMatchObject({ card: null, waiting: false });
    });

    it("when the record can't be read: the page's own offers go on", async () => {
        state.eventsFail = true;
        const { result } = run();
        await waitFor(() => expect(result.current.waiting).toBe(false));
        expect(result.current.view).toBeNull();
    });
});
