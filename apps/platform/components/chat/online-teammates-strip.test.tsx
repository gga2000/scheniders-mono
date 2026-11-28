// @vitest-environment jsdom
// The live-team list moved from the top bar into the chat (Ali, 28 Nov). It
// must show the teammates who are online, never me, and open a chat on tap.

import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { usePresenceStore } from "@/store/use-presence-store";
import type { TenantPresenceUser } from "@/hooks/chat/use-tenant-presence";

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "me" } }) }));
vi.mock("@/components/providers/language-provider", () => ({
    useLanguage: () => ({ t: (key: string, fallback?: string) => fallback ?? key }),
}));

import { OnlineTeammatesStrip } from "./online-teammates-strip";

const person = (id: string, display_name: string, activity?: string): TenantPresenceUser => ({
    id,
    display_name,
    role: "member",
    online_at: "2026-11-28T20:00:00Z",
    status: "online",
    activity,
});

afterEach(() => {
    cleanup();
    usePresenceStore.getState().setUsers([]);
});

describe("OnlineTeammatesStrip", () => {
    it("lists online teammates without me, and a tap starts a chat", () => {
        usePresenceStore.getState().setUsers([person("me", "Ali"), person("u1", "Noor Hassan", "Order #7224"), person("u2", "Karrar")]);
        const onMessage = vi.fn();
        render(<OnlineTeammatesStrip onMessage={onMessage} busyId={null} />);

        expect(screen.queryByRole("button", { name: "Message Ali" })).toBeNull();
        const noor = screen.getByRole("button", { name: "Message Noor Hassan" });
        expect(noor.getAttribute("title")).toBe("Noor Hassan · Order #7224");
        expect(screen.getByText("Noor")).toBeTruthy();
        expect(screen.getByText("2")).toBeTruthy();

        fireEvent.click(noor);
        expect(onMessage).toHaveBeenCalledWith("u1");
    });

    it("says nobody else is online when only I am", () => {
        usePresenceStore.getState().setUsers([person("me", "Ali")]);
        render(<OnlineTeammatesStrip onMessage={vi.fn()} busyId={null} />);
        expect(screen.getByText("No one else online")).toBeTruthy();
        expect(screen.queryAllByRole("button")).toHaveLength(0);
    });

    it("keeps live statuses in step with the online list", () => {
        usePresenceStore.getState().setUsers([{ ...person("u1", "Noor"), status: "idle" }]);
        expect(usePresenceStore.getState().statuses).toEqual({ u1: "idle" });
    });
});
