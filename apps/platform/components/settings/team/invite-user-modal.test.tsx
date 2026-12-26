// Creating a login as admin: the server first wants the admin to confirm it
// is them (step_up_required, security review round 3, R3-01), and the form
// goes again with the proof.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const authedFetch = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: (input: string, init?: RequestInit) => authedFetch(input, init) }));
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

import { useConfirmEmailStore } from "@/store/use-confirm-email-store";
import { InviteUserModal } from "./invite-user-modal";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const stepUp = () => json(403, { error: "قبل ما تخلّي أحد مدير بالمتجر، لازم نتأكد إنه انت.", code: "step_up_required" });

/** The create-user route's answers, in order. */
function answers(...replies: Response[]) {
    authedFetch.mockImplementation(async (input) => {
        const next = replies.shift();
        if (!next) throw new Error(`unexpected call ${input}`);
        return next;
    });
}

const createCalls = () => authedFetch.mock.calls.filter(([input]) => input === "/api/auth/create-user");
const sentBody = (n: number) => JSON.parse(String(createCalls()[n]?.[1]?.body)) as Record<string, unknown>;

const LOGIN = { email: "ali@example.com", password: "long-enough-1", displayName: "Ali", role: "admin", tenantId: "t1" };

function fillAsAdminAndCreate() {
    const onClose = vi.fn();
    const onUserCreated = vi.fn();
    const { container } = render(<InviteUserModal onClose={onClose} onUserCreated={onUserCreated} />);
    const field = (selector: string) => {
        const element = container.querySelector(selector);
        if (!element) throw new Error(`no ${selector}`);
        return element;
    };
    fireEvent.change(field('input[type="email"]'), { target: { value: LOGIN.email } });
    fireEvent.change(field('input[type="password"]'), { target: { value: LOGIN.password } });
    fireEvent.change(field('input[type="text"]'), { target: { value: LOGIN.displayName } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "admin" } });
    fireEvent.click(screen.getByRole("button", { name: "team.invite.create" }));
    return { onClose, onUserCreated };
}

describe("InviteUserModal creating an admin login", () => {
    afterEach(() => {
        cleanup();
        authedFetch.mockReset();
    });

    it("asks the admin to confirm it is them, then creates the login with the proof", async () => {
        answers(stepUp(), json(200, { success: true }));
        const { onUserCreated } = fillAsAdminAndCreate();

        const dialog = await screen.findByTestId("step-up-dialog");
        expect(dialog.getAttribute("data-purpose")).toBe("admin");
        expect(sentBody(0)).toEqual(LOGIN);
        expect(onUserCreated).not.toHaveBeenCalled();
        expect(screen.queryByRole("alert")).toBeNull();

        fireEvent.click(screen.getByText("prove"));
        await waitFor(() => expect(onUserCreated).toHaveBeenCalledTimes(1));
        expect(createCalls()).toHaveLength(2);
        expect(sentBody(1)).toEqual({ ...LOGIN, step_up_token: "tok" });
        expect(screen.queryByTestId("step-up-dialog")).toBeNull();
    });

    it("asks an owner who has not confirmed their email to do that first", async () => {
        answers(json(403, { success: false, error: "أكّد إيميلك أول", code: "email_unproven" }));
        const { onUserCreated } = fillAsAdminAndCreate();
        await waitFor(() => expect(useConfirmEmailStore.getState()).toMatchObject({ open: true, reason: "team" }));
        expect(onUserCreated).not.toHaveBeenCalled();
        expect(screen.queryByRole("alert")).toBeNull();
        useConfirmEmailStore.getState().hide();
    });

    it("closing the dialog creates nothing and sends nothing more", async () => {
        answers(stepUp());
        const { onUserCreated } = fillAsAdminAndCreate();
        fireEvent.click(await screen.findByText("later"));

        await waitFor(() => expect(screen.queryByTestId("step-up-dialog")).toBeNull());
        expect(createCalls()).toHaveLength(1);
        expect(onUserCreated).not.toHaveBeenCalled();
        expect(screen.getByRole("button", { name: "team.invite.create" }).hasAttribute("disabled")).toBe(false);
    });

    it("shows the server's message, with no dialog, when it refuses for another reason", async () => {
        answers(json(400, { error: "seat_limit" }));
        const { onUserCreated } = fillAsAdminAndCreate();

        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.getByRole("alert").textContent).toBe("seat_limit");
        expect(screen.queryByTestId("step-up-dialog")).toBeNull();
        expect(onUserCreated).not.toHaveBeenCalled();
    });
});
