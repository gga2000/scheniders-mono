import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// /team's roster said the owner had «أبداً» (never) signed in (new-merchant
// test C9): the profile time is written only when the browser sees the
// sign-in, and a magic link or a passkey finishes on the server.

const db = vi.hoisted(() => ({
    rpc: vi.fn(),
    members: [] as { user_id: string; role: string }[],
    profiles: [] as Record<string, unknown>[],
    reportError: vi.fn(),
}));

vi.mock("@/lib/report-error", () => ({ reportError: db.reportError }));
vi.mock("@/lib/supabase", () => ({
    supabase: {
        rpc: db.rpc,
        from: (table: string) => {
            const rows = table === "tenant_members" ? db.members : db.profiles;
            const query = {
                select: () => query,
                eq: () => query,
                in: () => Promise.resolve({ data: rows, error: null }),
                then: (resolve: (value: { data: unknown; error: null }) => unknown) => resolve({ data: rows, error: null }),
            };
            return query;
        },
    },
}));

import { useTeamLeaderboard } from "./use-team-leaderboard";

const STORE = "33333333-3333-4333-8333-333333333333";

const profile = (id: string, lastLogin: string | null) => ({
    id,
    email: `${id}@example.com`,
    display_name: id,
    avatar_url: null,
    role: "employee",
    is_active: true,
    last_login_at: lastLogin,
});

function wrapper() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const Wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return Wrapper;
}

const renderRoster = () =>
    renderHook(() => useTeamLeaderboard({ timeRange: "all", tenantId: STORE, enabled: true, onError: () => undefined }), {
        wrapper: wrapper(),
    });

const lastLogins = (rows: { user_id: string; last_login_at: string | null }[]) =>
    Object.fromEntries(rows.map((r) => [r.user_id, r.last_login_at]));

beforeEach(() => {
    db.rpc.mockReset();
    db.reportError.mockReset();
    db.members = [
        { user_id: "owner", role: "admin" },
        { user_id: "cashier", role: "employee" },
        { user_id: "new-hire", role: "employee" },
    ];
    db.profiles = [
        // Signed in by magic link: the browser never wrote the time.
        profile("owner", null),
        // Signed in with a password last: the browser's time is the later one.
        profile("cashier", "2026-11-29T09:00:00Z"),
        profile("new-hire", null),
    ];
});

describe("useTeamLeaderboard last sign-in", () => {
    it("shows every member's real last sign-in, whatever way they signed in", async () => {
        db.rpc.mockImplementation((fn: string) => {
            if (fn === "team_leaderboard") return Promise.resolve({ data: [], error: null });
            if (fn === "team_last_sign_ins") {
                return Promise.resolve({
                    data: [
                        { user_id: "owner", last_sign_in_at: "2026-11-29T07:30:00+00:00" },
                        { user_id: "cashier", last_sign_in_at: "2026-11-28T09:00:00+00:00" },
                        { user_id: "new-hire", last_sign_in_at: null },
                    ],
                    error: null,
                });
            }
            throw new Error(`unexpected rpc ${fn}`);
        });

        const { result } = renderRoster();

        await waitFor(() => expect(result.current.leaderboard).toHaveLength(3));
        expect(lastLogins(result.current.leaderboard)).toEqual({
            owner: "2026-11-29T07:30:00+00:00",
            cashier: "2026-11-29T09:00:00Z",
            "new-hire": null,
        });
        expect(db.rpc).toHaveBeenCalledWith("team_last_sign_ins", { p_tenant_id: STORE });
    });

    it("if the sign-in read fails, the roster still loads with the profile's times", async () => {
        db.rpc.mockImplementation((fn: string) => {
            if (fn === "team_leaderboard") return Promise.resolve({ data: [], error: null });
            if (fn === "team_last_sign_ins") return Promise.resolve({ data: null, error: { message: "boom" } });
            throw new Error(`unexpected rpc ${fn}`);
        });

        const { result } = renderRoster();

        await waitFor(() => expect(result.current.leaderboard).toHaveLength(3));
        expect(lastLogins(result.current.leaderboard)).toEqual({
            owner: null,
            cashier: "2026-11-29T09:00:00Z",
            "new-hire": null,
        });
        expect(db.reportError).toHaveBeenCalledTimes(1);
    });
});
