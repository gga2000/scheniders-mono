/// <reference types="vitest/globals" />
// @vitest-environment jsdom

// Staff wait until the owner has confirmed their email: the invite card says
// so before anything is typed, and opens the window when the server refuses.

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = { tenantId: "t1", user: { id: "u1", app_metadata: {} as Record<string, unknown> } };
const authedFetch = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();
const toast = { error: vi.fn(), success: vi.fn() };
const pendingInvite = { id: "i1", email: "staff@example.com", phone: null, role: "employee", display_name: null, status: "pending", created_at: "2026-12-25T10:00:00Z", expires_at: "2027-01-01T10:00:00Z" };

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => auth }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: (input: string, init?: RequestInit) => authedFetch(input, init) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: (...said: unknown[]) => toast.error(...said), success: (...said: unknown[]) => toast.success(...said) } }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-billing", () => ({ usePlanLimitsList: () => ({ data: undefined }) }));
vi.mock("@/components/auth/step-up-dialog", () => ({ StepUpDialog: () => <div data-testid="step-up-dialog" /> }));
vi.mock("@/lib/supabase", () => {
    const list = { select: () => list, eq: () => list, order: () => Promise.resolve({ data: [pendingInvite] }) };
    return { supabase: { from: () => list, rpc: () => Promise.resolve({ data: { limit: 3, used: 1 } }) } };
});

import { useConfirmEmailStore } from "@/store/use-confirm-email-store";
import { GoogleInvitesCard } from "./google-invites-card";

const refused = () => new Response(JSON.stringify({ success: false, code: "email_unproven", error: "أكّد إيميلك أول" }), { status: 403 });
const asked = () => useConfirmEmailStore.getState();

beforeEach(() => {
    auth.user.app_metadata = {};
    authedFetch.mockImplementation(async () => refused());
});
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    asked().hide();
});

describe("GoogleInvitesCard and an owner who has not confirmed their email", () => {
    it("says so on top, with the button that opens the window", async () => {
        auth.user.app_metadata = { email_unproven: true };
        render(<GoogleInvitesCard />);
        expect((await screen.findByTestId("team-confirm-email")).textContent).toContain("confirmEmail.team.line");
        fireEvent.click(screen.getByRole("button", { name: "confirmEmail.team.button" }));
        expect(asked()).toMatchObject({ open: true, reason: "team" });
    });

    it("says nothing to one who has", async () => {
        render(<GoogleInvitesCard />);
        await screen.findByText("staff@example.com");
        expect(screen.queryByTestId("team-confirm-email")).toBeNull();
    });

    it("opens the window, not an error, when an invite is refused for it", async () => {
        render(<GoogleInvitesCard />);
        fireEvent.change(await screen.findByPlaceholderText("0770 123 4567"), { target: { value: "0770 123 4567" } });
        fireEvent.click(screen.getByRole("button", { name: "team.invite.makeLink" }));
        await waitFor(() => expect(asked()).toMatchObject({ open: true, reason: "team" }));
        expect(toast.error).not.toHaveBeenCalled();
    });

    it("the same when a waiting invite is sent again", async () => {
        render(<GoogleInvitesCard />);
        fireEvent.click(await screen.findByRole("button", { name: "team.invite.resend" }));
        await waitFor(() => expect(asked()).toMatchObject({ open: true, reason: "team" }));
        expect(authedFetch.mock.lastCall?.[1]?.method).toBe("PATCH");
        expect(toast.error).not.toHaveBeenCalled();
    });
});
