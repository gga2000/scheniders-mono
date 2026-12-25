// The strip on top of the Team settings: it never shows a number it did not read.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const auth = vi.hoisted(() => ({ role: "admin" }));
const team = vi.hoisted(() => ({ members: [] as unknown[] }));
const getActivityLogs = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ role: auth.role, tenantId: "t1" }) }));
vi.mock("@/components/ui/number-ticker", async (original) => ({
    ...(await original<typeof import("@/components/ui/number-ticker")>()),
    NumberTicker: ({ value }: { value: number }) => <>{value}</>,
}));
vi.mock("@/lib/activity-logger", () => ({ activityLogger: { getActivityLogs } }));
vi.mock("@/lib/supabase", () => {
    const query = { select: () => query, eq: () => query, then: (done: (v: unknown) => void) => done({ count: 0, error: null }) };
    return { supabase: { from: () => query } };
});
vi.mock("./team/use-team-members", () => ({
    useTeamMembers: () => ({ members: team.members, loading: team.members.length === 0, reload: vi.fn(), toggleActive: vi.fn(), pausingAdmin: null, setPausingAdmin: vi.fn() }),
}));
vi.mock("./team/members-panel", () => ({ MembersPanel: () => null }));
vi.mock("./team/activity-panel", () => ({ ActivityPanel: () => null }));
vi.mock("./team/role-permissions", () => ({ RolePermissions: () => null }));
vi.mock("./team/add-member-dialog", () => ({ AddMemberDialog: () => null }));
vi.mock("./team/invite-user-modal", () => ({ InviteUserModal: () => null }));
vi.mock("./team/edit-user-modal", () => ({ EditUserModal: () => null }));
vi.mock("@/components/auth/step-up-dialog", () => ({ StepUpDialog: () => null }));
vi.mock("@/components/plans/plan-gate", () => ({ PlanGate: () => null }));
vi.mock("@/components/settings/pages-settings", () => ({ PageSettings: () => null }));
vi.mock("@/components/settings/support-visits-settings", () => ({ SupportVisitsSettings: () => null }));

import { LanguageProvider } from "@/components/providers/language-provider";
import { TeamAccessSettings } from "./team-access-settings";

const show = () => render(<LanguageProvider><TeamAccessSettings /></LanguageProvider>).container;
const stat = (box: HTMLElement, id: string) => box.querySelector(`[data-stat="${id}"]`)?.textContent;

beforeEach(() => {
    localStorage.setItem("schneiders_language", "en");
    window.history.replaceState(null, "", "/settings?section=team");
    getActivityLogs.mockReset().mockResolvedValue({ data: [], count: 7 });
    auth.role = "admin";
    team.members = [{ id: "m1", is_active: false, last_login_at: null }];
});
afterEach(cleanup);

describe("Team settings strip", () => {
    it("counts today's actions for an admin", async () => {
        const box = show();
        await waitFor(() => expect(stat(box, "actions")).toBe("7"));
        expect(stat(box, "paused")).toBe("1");
    });

    it("leaves the actions out for anyone who may not read the log", () => {
        auth.role = "employee";
        const box = show();
        expect(stat(box, "actions")).toBeUndefined();
        expect(stat(box, "paused")).toBe("1");
        expect(getActivityLogs).not.toHaveBeenCalled();
    });

    it("shows a dash, not 0, until the members are read", () => {
        team.members = [];
        expect(stat(show(), "paused")).toBe("—");
    });
});

describe("Team settings tabs", () => {
    const open = () => screen.getByRole("tab", { selected: true }).textContent;

    it("keeps the open tab in the address, so a refresh returns to it", () => {
        show();
        expect(open()).toBe("Members");
        fireEvent.click(screen.getByRole("tab", { name: "Who opens what" }));
        expect(window.location.search).toBe("?section=team&tab=access");
        cleanup();
        show();
        expect(open()).toBe("Who opens what");
    });

    it("opens the tab that holds the setting a link names", () => {
        window.history.replaceState(null, "", "/settings?section=team&focus=support-activity");
        show();
        expect(open()).toBe("What happened");
    });
});
