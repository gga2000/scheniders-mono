import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";

/**
 * Every teammate's browser builds its own presence payload, so «Online now»
 * shows a payload only under its own presence key, only for an active member
 * of the shop, and with the team list's name, photo and role. A support
 * look-only view never joins the shop's presence channel at all.
 */

type SyncHandler = () => void;

const H = vi.hoisted(() => ({
    auth: {
        user: { id: "u-me", email: "me@shop.test" } as { id: string; email: string } | null,
        profile: { display_name: "Me", avatar_url: null, role: "admin" },
        tenantId: "t-1" as string | null,
        supportView: null as { expiresAt: string | null } | null,
    },
    members: [] as Array<{ user_id: string; display_name: string; avatar_url: string | null; role: string }>,
    state: {} as Record<string, unknown[]>,
    sync: null as SyncHandler | null,
    channel: vi.fn(),
    track: vi.fn(),
}));

vi.mock("@/lib/supabase", () => {
    const channel = {
        on(_type: string, _config: unknown, handler: SyncHandler) {
            H.sync = handler;
            return channel;
        },
        subscribe() {
            return channel;
        },
        presenceState: () => H.state,
        track: H.track,
    };
    H.channel.mockImplementation(() => channel);
    return { supabase: { channel: H.channel, removeChannel: () => undefined } };
});
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => H.auth }));
vi.mock("@/hooks/chat/use-tenant-members", () => ({ useTenantMembers: () => ({ data: H.members }) }));

import { onlineMembers, useTenantPresence } from "./use-tenant-presence";
import { usePresenceStore } from "@/store/use-presence-store";

const SARA = { user_id: "u-sara", display_name: "Sara", avatar_url: "https://cdn.test/sara.png", role: "employee" };
const OMAR = { user_id: "u-omar", display_name: "Omar", avatar_url: null, role: "admin" };
const meta = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    display_name: "whatever the browser says",
    role: "owner",
    avatar_url: "https://evil.test/x.png",
    online_at: "2026-11-29T10:00:00.000Z",
    status: "online",
    presence_ref: `ref-${id}`,
    ...over,
});

describe("onlineMembers", () => {
    it("shows a member under their own key, with the team list's name, photo and role", () => {
        expect(onlineMembers({ "u-sara": [meta("u-sara", { activity: "Order #7224", status: "idle" })] }, [SARA])).toEqual([
            {
                id: "u-sara",
                display_name: "Sara",
                avatar_url: "https://cdn.test/sara.png",
                role: "employee",
                online_at: "2026-11-29T10:00:00.000Z",
                activity: "Order #7224",
                status: "idle",
            },
        ]);
    });

    it("ignores a payload claiming an id other than its presence key", () => {
        // Omar's browser tracks under his own key but claims to be Sara.
        expect(onlineMembers({ "u-omar": [meta("u-sara")] }, [SARA, OMAR])).toEqual([]);
    });

    it("ignores a key that is not an active member of the shop", () => {
        expect(onlineMembers({ "u-stranger": [meta("u-stranger")] }, [SARA])).toEqual([]);
    });

    it("shows nobody until the team list is known", () => {
        expect(onlineMembers({ "u-sara": [meta("u-sara")] }, [])).toEqual([]);
    });

    it("shows one person with several tabs once, from the freshest tab", () => {
        const users = onlineMembers(
            {
                "u-sara": [
                    meta("u-sara", { online_at: "2026-11-29T09:00:00.000Z", status: "away" }),
                    meta("u-sara", { online_at: "2026-11-29T10:30:00.000Z", status: "online" }),
                ],
            },
            [SARA],
        );
        expect(users).toHaveLength(1);
        expect(users[0]).toMatchObject({ online_at: "2026-11-29T10:30:00.000Z", status: "online" });
    });

    it("keeps a malformed status or activity from reaching the screen", () => {
        const [sara] = onlineMembers({ "u-sara": [meta("u-sara", { status: "<b>boss</b>", activity: "x".repeat(500) })] }, [SARA]);
        expect(sara.status).toBe("online");
        expect(sara.activity).toBeUndefined();
        expect(onlineMembers({ "u-sara": [{ id: "u-sara" }] }, [SARA])).toEqual([]);
    });

    it("lists the newest first", () => {
        const users = onlineMembers(
            {
                "u-sara": [meta("u-sara", { online_at: "2026-11-29T09:00:00.000Z" })],
                "u-omar": [meta("u-omar", { online_at: "2026-11-29T11:00:00.000Z" })],
            },
            [SARA, OMAR],
        );
        expect(users.map((u) => u.id)).toEqual(["u-omar", "u-sara"]);
    });
});

describe("useTenantPresence", () => {
    beforeEach(() => {
        H.channel.mockClear();
        H.track.mockClear();
        H.sync = null;
        H.state = {};
        H.members = [SARA, OMAR];
        H.auth.supportView = null;
        usePresenceStore.getState().setUsers([]);
    });

    it("publishes only verified members into the store", () => {
        renderHook(() => useTenantPresence());
        expect(H.channel).toHaveBeenCalledWith("chat:tenant:t-1:presence", { config: { presence: { key: "u-me" }, private: true } });
        H.state = { "u-sara": [meta("u-sara")], "u-omar": [meta("u-sara")], "u-stranger": [meta("u-stranger")] };
        act(() => H.sync?.());
        expect(usePresenceStore.getState().users).toEqual([expect.objectContaining({ id: "u-sara", display_name: "Sara", role: "employee" })]);
        expect(usePresenceStore.getState().statuses).toEqual({ "u-sara": "online" });
    });

    it("never joins the shop's presence channel in a support look-only view", () => {
        H.auth.supportView = { expiresAt: "2026-11-29T12:00:00.000Z" };
        renderHook(() => useTenantPresence());
        expect(H.channel).not.toHaveBeenCalled();
        expect(H.track).not.toHaveBeenCalled();
        expect(usePresenceStore.getState().users).toEqual([]);
    });

    it("leaves the channel when a look-only view begins", () => {
        const { rerender } = renderHook(() => useTenantPresence());
        H.state = { "u-sara": [meta("u-sara")] };
        act(() => H.sync?.());
        expect(usePresenceStore.getState().users).toHaveLength(1);
        H.auth.supportView = { expiresAt: null };
        rerender();
        expect(usePresenceStore.getState().users).toEqual([]);
        expect(H.channel).toHaveBeenCalledTimes(1);
    });
});
