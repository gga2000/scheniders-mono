import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RecentAdmin } from "@/lib/recent-admins-client";

const loadRecentAdmins = vi.fn<() => Promise<RecentAdmin[]>>();
const removeRecentAdmin = vi.fn();

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, vars?: Record<string, string>) => (vars ? `${k} ${Object.values(vars).join(" ")}` : k) }),
    useTextDir: () => "ltr",
}));
vi.mock("@/components/auth/step-up-dialog", () => ({
    StepUpDialog: ({ purpose, onProven }: { purpose: string; onProven: (token: string) => void }) => (
        <button type="button" onClick={() => onProven("tok")}>{`confirm ${purpose}`}</button>
    ),
}));
vi.mock("@/lib/recent-admins-client", () => ({
    loadRecentAdmins: () => loadRecentAdmins(),
    removeRecentAdmin: (admin: unknown, token?: string) => removeRecentAdmin(admin, token),
}));

import { ResetRecentAdmins } from "./reset-recent-admins";

const SARA: RecentAdmin = { tenantId: "t1", shop: "متجر سارة", userId: "u1", role: "admin", extraPermissions: 0, name: "سارة", email: "sara@shop.iq", addedAt: "2026-11-27T10:00:00Z" };
const OMAR: RecentAdmin = { tenantId: "t2", shop: "Shop B", userId: "u2", role: "employee", extraPermissions: 3, name: null, email: "omar@shop.iq", addedAt: "2026-11-20T10:00:00Z" };

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("ResetRecentAdmins (after a forgot-password reset)", () => {
    it("lists the admins added lately, says plainly to remove one the owner does not know, and removes them", async () => {
        loadRecentAdmins.mockResolvedValueOnce([SARA]);
        removeRecentAdmin.mockResolvedValueOnce({ ok: true });
        render(<ResetRecentAdmins />);
        expect(await screen.findByText("سارة")).toBeTruthy();
        expect(screen.getByText("sara@shop.iq")).toBeTruthy();
        expect(screen.getByText("pwreset.done.adminsBody")).toBeTruthy();
        // One shop: no shop name on the row.
        expect(screen.queryByText(/pwreset.done.adminsShop/)).toBeNull();

        fireEvent.click(screen.getByText("pwreset.done.otherRemove"));
        await waitFor(() => expect(removeRecentAdmin).toHaveBeenCalledWith(SARA, undefined));
        expect(await screen.findByText("pwreset.done.adminsRemoved")).toBeTruthy();
        expect(screen.queryByText("pwreset.done.otherRemove")).toBeNull();
    });

    it("asks the owner to confirm it is them, then removes the admin with the proof (R4-AUTH-03)", async () => {
        loadRecentAdmins.mockResolvedValueOnce([SARA]);
        removeRecentAdmin.mockResolvedValueOnce({ ok: false, reason: "step_up" }).mockResolvedValueOnce({ ok: true });
        render(<ResetRecentAdmins />);
        fireEvent.click(await screen.findByText("pwreset.done.otherRemove"));
        fireEvent.click(await screen.findByText("confirm adminRevoke"));
        await waitFor(() => expect(removeRecentAdmin).toHaveBeenLastCalledWith(SARA, "tok"));
        expect(await screen.findByText("pwreset.done.adminsRemoved")).toBeTruthy();
    });

    it("names the shop when the owner has more than one", async () => {
        loadRecentAdmins.mockResolvedValueOnce([SARA, OMAR]);
        render(<ResetRecentAdmins />);
        expect(await screen.findByText("pwreset.done.adminsShop متجر سارة")).toBeTruthy();
        expect(screen.getByText("pwreset.done.adminsShop Shop B")).toBeTruthy();
        expect(screen.getByText("omar@shop.iq")).toBeTruthy();
    });

    it("says so when the removal is refused, and keeps the row", async () => {
        loadRecentAdmins.mockResolvedValueOnce([SARA]);
        removeRecentAdmin.mockResolvedValueOnce({ ok: false, reason: "failed" });
        render(<ResetRecentAdmins />);
        fireEvent.click(await screen.findByText("pwreset.done.otherRemove"));
        expect(await screen.findByText("pwreset.done.adminsRemoveFailed")).toBeTruthy();
        expect(screen.getByText("pwreset.done.otherRemove")).toBeTruthy();
    });

    it("shows nothing when no admin was added lately", async () => {
        loadRecentAdmins.mockResolvedValueOnce([]);
        const { container } = render(<ResetRecentAdmins />);
        await waitFor(() => expect(container.innerHTML).toBe(""));
    });

    it("says it could not check, with a retry that reads again", async () => {
        loadRecentAdmins.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([SARA]);
        render(<ResetRecentAdmins />);
        expect(await screen.findByText("pwreset.done.adminsFailed")).toBeTruthy();
        fireEvent.click(screen.getByText("pwreset.done.otherRetry"));
        expect(await screen.findByText("سارة")).toBeTruthy();
    });
});
