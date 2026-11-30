import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

/**
 * "Who is viewing this order" (presence:<order id>) is for the shop's own
 * members. A support look-only view never joins it: it would show up as a
 * teammate viewing the order and read which members have it open. The
 * database refuses the look too (realtime_order_presence_allowed); the app
 * does not try.
 */

type SubscribeHandler = (status: string) => void;

const H = vi.hoisted(() => ({
    auth: {
        user: { id: "u-me", email: "me@shop.test" } as { id: string; email: string } | null,
        profile: { display_name: "Me", avatar_url: null, role: "admin" },
        supportView: null as { expiresAt: string | null } | null,
        profileLoaded: true,
        role: "admin" as string | null,
    },
    subscribed: null as SubscribeHandler | null,
    channel: vi.fn(),
    removeChannel: vi.fn(),
    track: vi.fn(),
}));

vi.mock("@/lib/supabase", () => {
    const channel = {
        on() {
            return channel;
        },
        subscribe(handler: SubscribeHandler) {
            H.subscribed = handler;
            return channel;
        },
        presenceState: () => ({}),
        track: H.track,
    };
    H.channel.mockImplementation(() => channel);
    return { supabase: { channel: H.channel, removeChannel: H.removeChannel } };
});
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => H.auth }));

import { usePresence } from "./use-presence";

const ORDER = "40000000-0000-4000-8000-00000000000a";

describe("usePresence", () => {
    beforeEach(() => {
        H.channel.mockClear();
        H.removeChannel.mockClear();
        H.track.mockClear();
        H.subscribed = null;
        H.auth.supportView = null;
        H.auth.profileLoaded = true;
        H.auth.role = "admin";
    });
    // Unmount each test's hook: the channel registry is module-wide, so a
    // channel left open would be handed to the next test without a join.
    afterEach(cleanup);

    it("a member joins the order's private channel and is tracked there", () => {
        const { result, unmount } = renderHook(() => usePresence(ORDER));
        expect(H.channel).toHaveBeenCalledWith(`presence:${ORDER}`, {
            config: { private: true, presence: { key: "u-me" } },
        });
        act(() => H.subscribed?.("SUBSCRIBED"));
        expect(H.track).toHaveBeenCalledWith(expect.objectContaining({ id: "u-me" }));
        expect(result.current.isConnected).toBe(true);
        unmount();
        expect(H.removeChannel).toHaveBeenCalledTimes(1);
    });

    it("never joins an order's channel in a support look-only view", () => {
        H.auth.supportView = { expiresAt: "2026-11-30T12:00:00.000Z" };
        const { result } = renderHook(() => usePresence(ORDER));
        expect(H.channel).not.toHaveBeenCalled();
        expect(H.track).not.toHaveBeenCalled();
        expect(result.current.isConnected).toBe(false);
        expect(result.current.otherUsers).toEqual([]);
    });

    // The auth provider publishes the user before the access read says
    // whether the sign-in is look-only; supportView and profileLoaded arrive
    // together after it.
    it("never joins while a look-only view's access is still being read", () => {
        H.auth.profileLoaded = false;
        H.auth.role = null;
        const { rerender } = renderHook(() => usePresence(ORDER));
        expect(H.channel).not.toHaveBeenCalled();

        H.auth.supportView = { expiresAt: "2026-11-30T12:00:00.000Z" };
        H.auth.role = "viewer";
        H.auth.profileLoaded = true;
        rerender();
        expect(H.channel).not.toHaveBeenCalled();
    });

    it("does not join when the access read failed (loading over, no role)", () => {
        H.auth.role = null;
        renderHook(() => usePresence(ORDER));
        expect(H.channel).not.toHaveBeenCalled();
    });

    it("joins once a member's access read is in, and leaves when a look begins", () => {
        H.auth.profileLoaded = false;
        H.auth.role = null;
        const { rerender } = renderHook(() => usePresence(ORDER));
        expect(H.channel).not.toHaveBeenCalled();

        H.auth.role = "employee";
        H.auth.profileLoaded = true;
        rerender();
        expect(H.channel).toHaveBeenCalledTimes(1);

        H.auth.supportView = { expiresAt: null };
        rerender();
        expect(H.removeChannel).toHaveBeenCalledTimes(1);
        expect(H.channel).toHaveBeenCalledTimes(1);
    });
});
