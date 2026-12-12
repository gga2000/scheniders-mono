/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Plans phase 2: a new domain opens on Team (store.domain).
const plan = vi.hoisted(() => ({ allowed: true, show: vi.fn() }));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: plan.allowed, needs: "growth", plan: plan.allowed ? "growth" : "starter" }),
}));
vi.mock("@/store/use-upgrade-store", () => ({
    useUpgradeStore: (pick: (s: { show: (feature: string) => void }) => unknown) => pick({ show: plan.show }),
}));
vi.mock("@/components/plans/plan-gate", () => ({
    PlanLockedRow: ({ feature }: { feature: string }) => <div data-testid={`plan-locked-row-${feature}`} />,
}));

const state = vi.hoisted(() => ({
    rows: [] as unknown[],
    insertError: null as { code: string; message?: string } | null,
    inserted: [] as unknown[],
    toasts: { success: vi.fn(), error: vi.fn() },
}));

// authedFetch reads a fresh session per call; here the session token is fixed.
vi.mock("@/lib/authed-fetch", () => ({
    authedFetch: (input: string, init: RequestInit = {}) =>
        fetch(input, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: "Bearer tok-1" } }),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ session: { access_token: "tok-1" } }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: state.toasts }));
vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: () => ({
            select: () => ({
                eq: () => ({ order: () => Promise.resolve({ data: state.rows, error: null }) }),
            }),
            insert: (row: unknown) => {
                state.inserted.push(row);
                return {
                    select: () => ({
                        single: () => Promise.resolve({ data: row, error: state.insertError }),
                    }),
                };
            },
        }),
    },
}));

import { DomainDialog } from "./domain-dialog";

const fetchMock = vi.fn<typeof fetch>();

const wrap = (children: ReactNode) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        {children}
    </QueryClientProvider>
);

beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    state.rows = [{ id: "d1", tenant_id: "t1", domain: "shop.example.com", verified: false, verified_at: null, created_at: "2026-10-30" }];
    state.insertError = null;
    state.inserted = [];
    plan.allowed = true;
    vi.clearAllMocks();
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("DomainDialog", () => {
    it("does not say 'verified' when the endpoint answers verified:false", async () => {
        fetchMock.mockResolvedValue(new Response(JSON.stringify({ verified: false, error: "x" }), { status: 200 }));
        render(wrap(<DomainDialog tenantId="t1" slug="demo" locale="en" onClose={() => undefined} />));
        fireEvent.click(await screen.findByText("Verify"));
        await waitFor(() => expect(state.toasts.error).toHaveBeenCalled());
        expect(state.toasts.success).not.toHaveBeenCalled();
        const [, init] = fetchMock.mock.calls[0];
        expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer tok-1");
    });

    it("says 'verified' only when the endpoint confirms", async () => {
        fetchMock.mockResolvedValue(new Response(JSON.stringify({ verified: true }), { status: 200 }));
        render(wrap(<DomainDialog tenantId="t1" slug="demo" locale="en" onClose={() => undefined} />));
        fireEvent.click(await screen.findByText("Verify"));
        await waitFor(() => expect(state.toasts.success).toHaveBeenCalled());
    });

    it("rejects an invalid domain before touching the database", async () => {
        state.rows = [];
        render(wrap(<DomainDialog tenantId="t1" slug="demo" locale="en" onClose={() => undefined} />));
        fireEvent.click(await screen.findByText("Connect Custom Domain"));
        fireEvent.change(screen.getByLabelText("Domain Name"), { target: { value: "not a domain" } });
        fireEvent.click(screen.getByText("Connect"));
        await waitFor(() => expect(state.toasts.error).toHaveBeenCalled());
        expect(state.inserted).toEqual([]);
    });

    it("says when the store already has 5 domains waiting", async () => {
        state.rows = [];
        state.insertError = { code: "P0001", message: "domain_claim_limit" };
        render(wrap(<DomainDialog tenantId="t1" slug="demo" locale="en" onClose={() => undefined} />));
        fireEvent.click(await screen.findByText("Connect Custom Domain"));
        fireEvent.change(screen.getByLabelText("Domain Name"), { target: { value: "shop.example.com" } });
        fireEvent.click(screen.getByText("Connect"));
        await waitFor(() =>
            expect(state.toasts.error).toHaveBeenCalledWith("You have 5 domains waiting to be verified. Remove one first."),
        );
    });

    it("adds a cleaned domain and reports a duplicate as taken", async () => {
        state.rows = [];
        state.insertError = { code: "23505" };
        render(wrap(<DomainDialog tenantId="t1" slug="demo" locale="en" onClose={() => undefined} />));
        fireEvent.click(await screen.findByText("Connect Custom Domain"));
        fireEvent.change(screen.getByLabelText("Domain Name"), { target: { value: "https://Shop.Example.com/x" } });
        fireEvent.click(screen.getByText("Connect"));
        await waitFor(() => expect(state.toasts.error).toHaveBeenCalledWith("This domain is already added to your store."));
        expect(state.inserted).toEqual([{ tenant_id: "t1", domain: "shop.example.com" }]);
    });

    it("on Start keeps the domains already added and locks adding a new one", async () => {
        plan.allowed = false;
        render(wrap(<DomainDialog tenantId="t1" slug="demo" locale="en" onClose={() => undefined} />));
        expect(await screen.findByText("shop.example.com")).toBeTruthy();
        expect(screen.getByTestId("plan-locked-row-store.domain")).toBeTruthy();
        expect(screen.queryByText("Connect Custom Domain")).toBeNull();
    });

    it("opens the upgrade moment when the database refuses a domain for the plan", async () => {
        state.rows = [];
        state.insertError = { code: "P0001", message: "plan_locked_domain" };
        render(wrap(<DomainDialog tenantId="t1" slug="demo" locale="en" onClose={() => undefined} />));
        fireEvent.click(await screen.findByText("Connect Custom Domain"));
        fireEvent.change(screen.getByLabelText("Domain Name"), { target: { value: "shop.example.com" } });
        fireEvent.click(screen.getByText("Connect"));
        await waitFor(() => expect(plan.show).toHaveBeenCalledWith("store.domain"));
        expect(state.toasts.error).not.toHaveBeenCalled();
    });
});
