import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { stringToBase64URL } from "@supabase/ssr";
import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A weak line is not a sign-out, and an unanswered read is not "no account":
 * the app keeps the sign-in and what the device holds, runs on the last known
 * access, and asks again.
 */

const H = vi.hoisted(() => {
    let authCallback: ((event: string, session: unknown) => void) | null = null;
    const server = { down: false, noRow: false };
    const lost = { data: null, error: { message: "TypeError: Failed to fetch", code: "" } };
    function from(table: string) {
        const chain: Record<string, unknown> = {};
        for (const op of ["select", "eq", "is", "gt", "order", "limit", "update"]) chain[op] = () => chain;
        const answer = () => {
            if (server.down) return lost;
            if (table === "user_profiles") {
                return server.noRow
                    ? { data: null, error: { message: "0 rows", code: "PGRST116" } }
                    : { data: { id: "u-1", email: "a@b.c", display_name: null, avatar_url: null, role: "employee", current_tenant_id: "t-1" }, error: null };
            }
            if (table === "tenant_members") return { data: { role: "admin" }, error: null };
            if (table === "role_permissions") return { data: [{ role: "admin", permission: "orders.view" }], error: null };
            return { data: [], error: null };
        };
        chain.single = () => Promise.resolve(answer());
        chain.maybeSingle = () => Promise.resolve(answer());
        chain.then = (resolve: (r: unknown) => unknown) => Promise.resolve(answer()).then(resolve);
        return chain;
    }
    const live = { user: { id: "u-1", email: "a@b.c", app_metadata: {} }, access_token: "tok" };
    return {
        server,
        live,
        emit: (event: string, session: unknown = live) => authCallback?.(event, session),
        getSession: vi.fn(),
        refreshSession: vi.fn(),
        signOut: vi.fn(async () => ({ error: null })),
        from,
        onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
            authCallback = cb;
            return { data: { subscription: { unsubscribe: () => {} } } };
        },
    };
});

vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: H.from,
        auth: { onAuthStateChange: H.onAuthStateChange, getSession: H.getSession, refreshSession: H.refreshSession, signOut: H.signOut },
        realtime: { setAuth: async () => {} },
    },
}));
vi.mock("@/lib/activity-logger", () => ({ activityLogger: { log: vi.fn() } }));

import { AuthProvider, useAuth } from "./auth-provider";
import { CREATE_ORDER_DRAFT_PREFIX } from "@/lib/orders/create-order-draft";

const DRAFT = `${CREATE_ORDER_DRAFT_PREFIX}t-1:u-1`;
const COOKIE = "sb-abc-auth-token";

function Probe() {
    const { user, role, tenantId, profileLoaded, profileMissing, connectionLost, isLoading } = useAuth();
    return <div data-testid="probe">{JSON.stringify({ user: user?.id ?? null, role, tenantId, profileLoaded, profileMissing, connectionLost, isLoading })}</div>;
}
const state = () => JSON.parse(screen.getByTestId("probe").textContent ?? "{}") as Record<string, unknown>;
const open = () => render(<AuthProvider><Probe /></AuthProvider>);

/** One good visit, so the device knows this user. */
async function visitOnce() {
    const view = open();
    act(() => H.emit("INITIAL_SESSION"));
    await waitFor(() => expect(state()).toMatchObject({ role: "admin", profileLoaded: true }));
    view.unmount();
}

beforeEach(() => {
    localStorage.clear();
    Object.assign(H.server, { down: false, noRow: false });
    H.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null });
    H.refreshSession.mockReset();
    H.signOut.mockClear();
    document.cookie = `${COOKIE}=base64-${stringToBase64URL(JSON.stringify(H.live))}`;
    localStorage.setItem(DRAFT, "typed");
});
afterEach(() => {
    vi.useRealTimers();
    cleanup();
    document.cookie = `${COOKIE}=; max-age=0`;
});

describe("AuthProvider on a weak line", () => {
    it("never reads a failed profile read as no account, and recovers by itself", async () => {
        H.server.down = true;
        vi.useFakeTimers({ shouldAdvanceTime: true });
        open();
        act(() => H.emit("INITIAL_SESSION"));
        await waitFor(() => expect(state()).toMatchObject({ connectionLost: true, profileMissing: false, profileLoaded: false }));

        H.server.down = false;
        H.getSession.mockResolvedValue({ data: { session: H.live }, error: null });
        await act(() => vi.advanceTimersByTimeAsync(3_500));
        expect(state()).toMatchObject({ connectionLost: false, role: "admin", profileLoaded: true });
    });

    it("still says no account when the server answers that there is none", async () => {
        H.server.noRow = true;
        open();
        act(() => H.emit("INITIAL_SESSION"));
        await waitFor(() => expect(state()).toMatchObject({ profileMissing: true, connectionLost: false }));
    });

    it("opens on the last known access when the reads fail", async () => {
        await visitOnce();
        H.server.down = true;
        open();
        act(() => H.emit("INITIAL_SESSION"));
        await waitFor(() => expect(state()).toMatchObject({ role: "admin", tenantId: "t-1", profileLoaded: true, connectionLost: true }));
    });

    it("keeps the sign-in and the unfinished order when the token could not be renewed", async () => {
        await visitOnce();
        open();
        act(() => H.emit("INITIAL_SESSION", null));
        expect(state()).toMatchObject({ user: "u-1", role: "admin", tenantId: "t-1", connectionLost: true, isLoading: false });
        expect(localStorage.getItem(DRAFT)).toBe("typed");
        // The line is back: the renewed token arrives and the access is read afresh.
        act(() => H.emit("TOKEN_REFRESHED"));
        await waitFor(() => expect(state()).toMatchObject({ connectionLost: false, role: "admin" }));
    });

    it("signs out, and clears the device, when there is no sign-in left", async () => {
        await visitOnce();
        document.cookie = `${COOKIE}=; max-age=0`;
        open();
        act(() => H.emit("INITIAL_SESSION", null));
        expect(state()).toMatchObject({ user: null, role: null, connectionLost: false });
        expect(Object.keys(localStorage)).toEqual([]);
    });

    it("does not sign out when a check gets no answer, but does when the token is refused", async () => {
        open();
        act(() => H.emit("INITIAL_SESSION"));
        await waitFor(() => expect(state()).toMatchObject({ role: "admin" }));
        H.refreshSession.mockResolvedValue({ error: new AuthRetryableFetchError("Failed to fetch", 0) });
        await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
        await waitFor(() => expect(H.refreshSession).toHaveBeenCalledTimes(1));
        expect(H.signOut).not.toHaveBeenCalled();
        H.refreshSession.mockResolvedValue({ error: new Error("refresh token revoked") });
        await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
        await waitFor(() => expect(H.signOut).toHaveBeenCalled());
    });
});
