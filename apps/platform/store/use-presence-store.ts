import { create } from "zustand";
import type { PresenceStatus, TenantPresenceUser } from "@/hooks/chat/use-tenant-presence";

interface PresenceState {
    /** Everyone in the shop with the app open right now, me included, newest first. */
    users: TenantPresenceUser[];
    statuses: Record<string, PresenceStatus>;
    setUsers: (users: TenantPresenceUser[]) => void;
}

/** Live presence. WRITTEN by the single tenant-presence subscription
 *  (ChatRuntime via useTenantPresence) and READ by avatar consumers and the
 *  chat's online strip — no consumer here opens a realtime channel, so the
 *  single-subscription invariant holds. */
export const usePresenceStore = create<PresenceState>((set) => ({
    users: [],
    statuses: {},
    setUsers: (users) => set({ users, statuses: Object.fromEntries(users.map((u) => [u.id, u.status])) }),
}));

/** Read one user's live status without subscribing to realtime. Absent → "offline". */
export function usePresenceStatus(userId: string | null | undefined): PresenceStatus | "offline" {
    return usePresenceStore((s) => (userId ? s.statuses[userId] : undefined) ?? "offline");
}
