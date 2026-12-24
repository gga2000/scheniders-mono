import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/**
 * The auth provider publishes the tenant from the profile row before its
 * access read says whether this sign-in is a support look-only view. With the
 * real provider in front of the presence hook: a look-only viewer never joins
 * the shop's presence channel, not even for the render where the tenant is
 * known and the look is not; profileLoaded is false then, and turns true in
 * the same render as supportView. A member joins once the read is in.
 */

const TENANT = "10000000-0000-4000-8000-00000000000a";

const H = vi.hoisted(() => {
    type Result = { data: unknown; error: { message: string } | null };
    const held: Array<() => void> = [];
    const S = {
        supportViewer: false,
        memberRole: null as string | null,
        holdSupportRead: false,
        failSupportRead: false,
        channels: [] as string[],
        renders: [] as Array<{ tenantId: string | null; profileLoaded: boolean; supportView: unknown; connectionLost: boolean }>,
    };
    let authCallback: ((event: string, session: unknown) => void) | null = null;

    function answer(table: string): Result {
        if (table === "user_profiles") return { data: { id: "u-1", role: "employee", current_tenant_id: "10000000-0000-4000-8000-00000000000a" }, error: null };
        if (table === "tenant_members") return { data: S.memberRole ? { role: S.memberRole } : null, error: null };
        if (table === "support_view_sessions") {
            return S.failSupportRead
                ? { data: null, error: { message: "read failed" } }
                : { data: { expires_at: "2099-01-01T00:00:00.000Z" }, error: null };
        }
        return { data: [], error: null };
    }

    function from(table: string) {
        const chain: Record<string, unknown> = {};
        for (const op of ["select", "single", "maybeSingle", "update", "eq", "is", "gt", "order", "limit"]) chain[op] = () => chain;
        chain.then = (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) => {
            const result = answer(table);
            if (table === "support_view_sessions" && S.holdSupportRead) {
                return new Promise<Result>((r) => held.push(() => r(result))).then(resolve, reject);
            }
            return Promise.resolve(result).then(resolve, reject);
        };
        return chain;
    }

    const session = () => ({
        user: { id: "u-1", email: "a@b.c", app_metadata: S.supportViewer ? { support_viewer: true } : {} },
        access_token: "tok",
    });
    const channel = {
        on: () => channel,
        subscribe: () => channel,
        presenceState: () => ({}),
        track: async () => "ok",
    };

    return {
        S,
        release() {
            for (const r of held.splice(0)) r();
        },
        emit(event: string) {
            authCallback?.(event, session());
        },
        supabase: {
            from,
            auth: {
                onAuthStateChange: (cb: (event: string, s: unknown) => void) => {
                    authCallback = cb;
                    return { data: { subscription: { unsubscribe: () => {} } } };
                },
                getSession: async () => ({ data: { session: session() }, error: null }),
            },
            realtime: { setAuth: async () => {} },
            channel: (topic: string) => {
                S.channels.push(topic);
                return channel;
            },
            removeChannel: () => undefined,
        },
    };
});

vi.mock("@/lib/supabase", () => ({ supabase: H.supabase }));
vi.mock("@/lib/activity-logger", () => ({ activityLogger: { log: vi.fn() } }));
vi.mock("@/hooks/chat/use-tenant-members", () => ({ useTenantMembers: () => ({ data: [] }) }));

import { AuthProvider, useAuth } from "@/components/auth/auth-provider";
import { useTenantPresence } from "./use-tenant-presence";

function Runtime() {
    const { tenantId, profileLoaded, supportView, connectionLost } = useAuth();
    H.S.renders.push({ tenantId, profileLoaded, supportView, connectionLost });
    useTenantPresence();
    return null;
}

function mount() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
        <QueryClientProvider client={qc}>
            <AuthProvider>
                <Runtime />
            </AuthProvider>
        </QueryClientProvider>,
    );
    act(() => H.emit("INITIAL_SESSION"));
}

beforeEach(() => {
    Object.assign(H.S, { supportViewer: false, memberRole: null, holdSupportRead: false, failSupportRead: false, channels: [], renders: [] });
});
afterEach(cleanup);

describe("presence and the auth provider's load order", () => {
    it("a look-only viewer never joins, not even while the tenant is known and the look is not", async () => {
        H.S.supportViewer = true;
        H.S.holdSupportRead = true;
        mount();

        // The tenant is out; the look-only read has not answered.
        await waitFor(() => expect(H.S.renders.some((r) => r.tenantId === TENANT)).toBe(true));
        const early = H.S.renders.filter((r) => r.tenantId === TENANT);
        expect(early.every((r) => r.profileLoaded === false && r.supportView === null)).toBe(true);

        await act(async () => H.release());
        await waitFor(() => expect(H.S.renders.at(-1)).toMatchObject({ tenantId: TENANT, profileLoaded: true }));
        // Loaded only together with the look: no render is loaded without it.
        expect(H.S.renders.some((r) => r.profileLoaded && r.supportView === null)).toBe(false);
        expect(H.S.channels).toEqual([]);
    });

    it("a look-only viewer whose look read fails does not join either", async () => {
        H.S.supportViewer = true;
        H.S.failSupportRead = true;
        mount();
        // A read that failed is asked again; until it answers, nothing is loaded.
        await waitFor(() => expect(H.S.renders.at(-1)).toMatchObject({ tenantId: TENANT, connectionLost: true }));
        expect(H.S.renders.some((r) => r.profileLoaded)).toBe(false);
        expect(H.S.channels).toEqual([]);
    });

    it("a member joins the shop's channel once the access read is in", async () => {
        H.S.memberRole = "employee";
        mount();
        await waitFor(() => expect(H.S.channels).toEqual([`chat:tenant:${TENANT}:presence`]));
        expect(H.S.renders.at(-1)).toMatchObject({ profileLoaded: true, supportView: null });
    });
});
