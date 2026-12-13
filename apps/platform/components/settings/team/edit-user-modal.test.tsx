// Making a member admin from the edit window: the server first wants the
// admin to confirm it is them (step_up_required, security review round 3,
// R3-01), and the save goes again with the proof.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const authedFetch = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();
const rpc = vi.fn<(name: string, args: unknown) => Promise<{ error: null }>>(async () => ({ error: null }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "en" }) }));
vi.mock("@/hooks/use-toast", () => ({ toast }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ user: { id: "admin-1" }, refreshProfile: vi.fn(), tenantId: "t1" }) }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: (input: string, init?: RequestInit) => authedFetch(input, init) }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: (name: string, args: unknown) => rpc(name, args) } }));
vi.mock("@/lib/activity-logger", () => ({ activityLogger: { log: vi.fn(async () => undefined), getActivityLogs: vi.fn(async () => ({ data: [], error: null })) } }));
vi.mock("@/app/actions/permissions", () => ({ toggleUserOverrideAction: vi.fn() }));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeature: () => ({ allowed: true, needs: "growth", plan: "growth" }) }));
vi.mock("@/lib/order-format-utils", () => ({ getOrderAge: () => "" }));
vi.mock("framer-motion", () => ({
    motion: new Proxy({}, { get: () => ({ children, className }: { children?: React.ReactNode; className?: string }) => <div className={className}>{children}</div> }),
}));
vi.mock("@/components/auth/step-up-dialog", () => ({
    StepUpDialog: ({ purpose, onProven, onClose }: { purpose: string; onProven: (token: string) => void; onClose: () => void }) => (
        <div data-testid="step-up-dialog" data-purpose={purpose}>
            <button type="button" onClick={() => onProven("tok")}>prove</button>
            <button type="button" onClick={onClose}>later</button>
        </div>
    ),
}));

import { EditUserModal } from "./edit-user-modal";
import type { UserProfile } from "./team-shared";

const MEMBER: UserProfile = {
    id: "member-1",
    email: "sara@example.com",
    display_name: "Sara",
    role: "employee",
    avatar_url: null,
    is_active: true,
    last_login_at: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const stepUp = () => json(403, { error: "قبل ما تخلّي أحد مسؤول بالمتجر، لازم نتأكد انه انت.", code: "step_up_required" });

/** The member-role route's answers, in order. */
function answers(...replies: Response[]) {
    authedFetch.mockImplementation(async (input) => {
        const next = replies.shift();
        if (!next) throw new Error(`unexpected call ${input}`);
        return next;
    });
}

const roleCalls = () => authedFetch.mock.calls.filter(([input]) => input === "/api/team/member-role");
const sentBody = (n: number) => JSON.parse(String(roleCalls()[n]?.[1]?.body)) as Record<string, unknown>;

function openAndMakeAdmin() {
    const onClose = vi.fn();
    const onUpdate = vi.fn();
    render(<EditUserModal user={MEMBER} onClose={onClose} onUpdate={onUpdate} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "admin" } });
    fireEvent.click(screen.getByRole("button", { name: "team.edit.save" }));
    return { onClose, onUpdate };
}

describe("EditUserModal making a member admin", () => {
    beforeEach(() => {
        toast.success.mockReset();
        toast.error.mockReset();
        rpc.mockClear();
    });
    afterEach(() => {
        cleanup();
        authedFetch.mockReset();
    });

    it("asks the admin to confirm it is them, then saves again with the proof", async () => {
        answers(stepUp(), json(200, { success: true, data: { userId: MEMBER.id, role: "admin" } }));
        const { onClose, onUpdate } = openAndMakeAdmin();

        const dialog = await screen.findByTestId("step-up-dialog");
        expect(dialog.getAttribute("data-purpose")).toBe("admin");
        expect(sentBody(0)).toEqual({ userId: MEMBER.id, role: "admin" });
        expect(onClose).not.toHaveBeenCalled();
        expect(toast.error).not.toHaveBeenCalled();

        fireEvent.click(screen.getByText("prove"));
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(roleCalls()).toHaveLength(2);
        expect(sentBody(1)).toEqual({ userId: MEMBER.id, role: "admin", step_up_token: "tok" });
        expect(onUpdate).toHaveBeenCalledTimes(1);
        expect(toast.success).toHaveBeenCalledWith("team.edit.saved");
        expect(screen.queryByTestId("step-up-dialog")).toBeNull();
    });

    it("closing the dialog leaves the member as they were and sends nothing more", async () => {
        answers(stepUp());
        const { onClose, onUpdate } = openAndMakeAdmin();
        fireEvent.click(await screen.findByText("later"));

        await waitFor(() => expect(screen.queryByTestId("step-up-dialog")).toBeNull());
        expect(roleCalls()).toHaveLength(1);
        expect(onUpdate).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByRole("button", { name: "team.edit.save" }).hasAttribute("disabled")).toBe(false);
    });

    it("says the save failed, with no dialog, when the server refuses for another reason", async () => {
        answers(json(403, { success: false, error: "making a member a store admin needs the app to check it is you first" }));
        const { onClose } = openAndMakeAdmin();

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith("team.edit.saveFail"));
        expect(screen.queryByTestId("step-up-dialog")).toBeNull();
        expect(onClose).not.toHaveBeenCalled();
    });
});

// Taking an admin's access away asks for the same proof (R4-AUTH-03).
describe("EditUserModal demoting or removing an admin", () => {
    const ADMIN: UserProfile = { ...MEMBER, id: "admin-2", email: "omar@example.com", display_name: "Omar", role: "admin" };
    const removeCalls = () => authedFetch.mock.calls.filter(([input]) => input === "/api/team/remove-member");
    const removeBody = (n: number) => JSON.parse(String(removeCalls()[n]?.[1]?.body)) as Record<string, unknown>;

    beforeEach(() => {
        toast.success.mockReset();
        toast.error.mockReset();
        rpc.mockClear();
    });
    afterEach(() => {
        cleanup();
        authedFetch.mockReset();
    });

    it("asks to confirm before demoting an admin, then saves again with the proof", async () => {
        answers(stepUp(), json(200, { success: true, data: { userId: ADMIN.id, role: "viewer" } }));
        const onClose = vi.fn();
        render(<EditUserModal user={ADMIN} onClose={onClose} onUpdate={vi.fn()} />);
        fireEvent.change(screen.getByRole("combobox"), { target: { value: "viewer" } });
        fireEvent.click(screen.getByRole("button", { name: "team.edit.save" }));

        const dialog = await screen.findByTestId("step-up-dialog");
        expect(dialog.getAttribute("data-purpose")).toBe("adminRevoke");
        fireEvent.click(screen.getByText("prove"));
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(sentBody(1)).toEqual({ userId: ADMIN.id, role: "viewer", step_up_token: "tok" });
    });

    it("removes through the server, asks to confirm for an admin, and removes again with the proof", async () => {
        answers(stepUp(), json(200, { success: true }));
        const onClose = vi.fn();
        render(<EditUserModal user={ADMIN} onClose={onClose} onUpdate={vi.fn()} />);
        fireEvent.click(screen.getByText("team.edit.remove"));
        fireEvent.click(screen.getByText("team.edit.removeYes"));

        const dialog = await screen.findByTestId("step-up-dialog");
        expect(dialog.getAttribute("data-purpose")).toBe("adminRevoke");
        expect(removeBody(0)).toEqual({ tenantId: "t1", userId: ADMIN.id });
        fireEvent.click(screen.getByText("prove"));
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(removeBody(1)).toEqual({ tenantId: "t1", userId: ADMIN.id, step_up_token: "tok" });
        expect(rpc).not.toHaveBeenCalledWith("remove_team_member", expect.anything());
    });
});
