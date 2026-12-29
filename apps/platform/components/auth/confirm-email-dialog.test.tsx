/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConfirmMail } from "@/lib/confirm-mail-client";

const askForConfirmMail = vi.fn<(fix?: { email: string; stepUpToken?: string }) => Promise<ConfirmMail>>();
const takeEmailProof = vi.fn<() => Promise<void>>();
const refreshSession = vi.fn<() => Promise<unknown>>();
const auth = { user: { id: "u1", email: "nour@example.com", confirmation_sent_at: "2026-12-25T10:00:00Z", app_metadata: { email_unproven: true } as Record<string, unknown> }, refreshProfile: vi.fn<() => Promise<void>>() };

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, string | number>) => (vars ? `${key}:${Object.values(vars).join(",")}` : key) }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { refreshSession: () => refreshSession() } } }));
vi.mock("@/lib/confirm-mail-client", () => ({ askForConfirmMail: (fix?: { email: string; stepUpToken?: string }) => askForConfirmMail(fix), takeEmailProof: () => takeEmailProof() }));
vi.mock("@/components/auth/step-up-dialog", () => ({
    StepUpDialog: ({ purpose, onProven, onClose }: { purpose: string; onProven: (token: string) => void; onClose: () => void }) => (
        <div data-testid="step-up-dialog" data-purpose={purpose}>
            <button type="button" onClick={() => onProven("tok")}>prove</button>
            <button type="button" onClick={onClose}>later</button>
        </div>
    ),
}));

import { useConfirmEmailStore, type ConfirmEmailReason } from "@/store/use-confirm-email-store";
import { ConfirmEmailDialog } from "./confirm-email-dialog";

function open(reason?: ConfirmEmailReason) {
    useConfirmEmailStore.getState().show(reason);
    return render(<ConfirmEmailDialog />);
}
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const address = () => screen.getByTestId("confirm-email-address").textContent;
const right = () => screen.getByLabelText("confirmEmail.right") as HTMLInputElement;
function fixTo(email: string) {
    press("confirmEmail.fix");
    fireEvent.change(right(), { target: { value: email } });
    press("signup.fix.saveEmail");
}

beforeEach(() => {
    auth.user = { ...auth.user, email: "nour@example.com", confirmation_sent_at: "2026-12-25T10:00:00Z", app_metadata: { email_unproven: true } };
    auth.refreshProfile.mockResolvedValue(undefined);
    refreshSession.mockResolvedValue({});
    takeEmailProof.mockResolvedValue(undefined);
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.resetAllMocks();
    useConfirmEmailStore.getState().hide();
});

describe("ConfirmEmailDialog", () => {
    it("says where the link went, sends it again, and counts the pause down", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        askForConfirmMail.mockResolvedValue({ ok: true, email: "nour@example.com" });
        open();
        expect(screen.getByText("confirmEmail.sentTo")).toBeTruthy();
        expect(address()).toBe("nour@example.com");
        press("signup.confirmResend");
        expect((await screen.findByRole("status")).textContent).toBe("signup.confirmResent:nour@example.com");
        expect(askForConfirmMail).toHaveBeenCalledWith(undefined);
        expect((screen.getByRole("button", { name: /^signup\.confirmResendIn:/ }) as HTMLButtonElement).disabled).toBe(true);
        await act(() => vi.advanceTimersByTimeAsync(61_000));
        expect((screen.getByRole("button", { name: "signup.confirmResend" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("waits as long as the auth server says, and names what went wrong", async () => {
        askForConfirmMail.mockResolvedValueOnce({ ok: false, reason: "failed" }).mockResolvedValueOnce({ ok: false, reason: "wait", seconds: 42 });
        open();
        press("signup.confirmResend");
        expect((await screen.findByRole("alert")).textContent).toBe("confirmEmail.failed");
        press("signup.confirmResend");
        expect(await screen.findByRole("button", { name: "signup.confirmResendIn:42" })).toBeTruthy();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("offers the first link when none could go out at sign-up", () => {
        auth.user = { ...auth.user, confirmation_sent_at: "" };
        open();
        expect(screen.getByText("confirmEmail.goesTo")).toBeTruthy();
        expect(screen.getByRole("button", { name: "confirmEmail.send" })).toBeTruthy();
    });

    it("moves the account to the right address, then shows that one", async () => {
        askForConfirmMail.mockResolvedValue({ ok: true, email: "noor@example.com" });
        refreshSession.mockImplementation(async () => {
            auth.user = { ...auth.user, email: "noor@example.com" };
        });
        open();
        fixTo("  Noor@Example.com ");
        expect((await screen.findByRole("status")).textContent).toBe("confirmEmail.moved:noor@example.com");
        expect(askForConfirmMail).toHaveBeenCalledWith({ email: "noor@example.com", stepUpToken: undefined });
        expect(auth.refreshProfile).toHaveBeenCalledTimes(1);
        expect(address()).toBe("noor@example.com");
    });

    it.each([
        ["", "signup.err.emailMissing"],
        ["noor@", "signup.err.emailInvalid"],
    ])("sends nothing for an address that cannot be one (%j)", async (typed, problem) => {
        open();
        fixTo(typed);
        expect((await screen.findByRole("alert")).textContent).toBe(problem);
        expect(askForConfirmMail).not.toHaveBeenCalled();
        // Typing takes the message away.
        fireEvent.change(right(), { target: { value: "noor" } });
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("goes back without sending when the address was right after all", async () => {
        open();
        fixTo("nour@example.com");
        expect(address()).toBe("nour@example.com");
        expect(askForConfirmMail).not.toHaveBeenCalled();
    });

    it.each([
        [{ ok: false, reason: "email_taken" }, "confirmEmail.taken"],
        // The pause is the old address's: for a new one it means the hour's mails are used up.
        [{ ok: false, reason: "wait", seconds: 30 }, "signup.err.tooMany"],
    ] as [ConfirmMail, string][])("keeps the typed address when it was refused", async (answer, problem) => {
        askForConfirmMail.mockResolvedValue(answer);
        open();
        fixTo("noor@example.com");
        expect((await screen.findByRole("alert")).textContent).toBe(problem);
        expect(right().value).toBe("noor@example.com");
    });

    it("asks the owner to confirm it is them first, then carries on with the same address", async () => {
        askForConfirmMail.mockResolvedValueOnce({ ok: false, reason: "step_up" }).mockResolvedValueOnce({ ok: true, email: "noor@example.com" });
        open();
        fixTo("noor@example.com");
        const proof = await screen.findByTestId("step-up-dialog");
        expect(proof.dataset.purpose).toBe("email");
        expect(screen.queryByTestId("confirm-email-dialog")).toBeNull();
        press("prove");
        await waitFor(() => expect(askForConfirmMail).toHaveBeenLastCalledWith({ email: "noor@example.com", stepUpToken: "tok" }));
        expect((await screen.findByRole("status")).textContent).toBe("confirmEmail.moved:noor@example.com");
    });

    it("comes back with the typed address when the proof is put off", async () => {
        askForConfirmMail.mockResolvedValue({ ok: false, reason: "step_up" });
        open();
        fixTo("noor@example.com");
        fireEvent.click(await screen.findByText("later"));
        expect(right().value).toBe("noor@example.com");
        expect(askForConfirmMail).toHaveBeenCalledTimes(1);
    });

    it("looks again when the server says the email is confirmed already", async () => {
        askForConfirmMail.mockResolvedValue({ ok: false, reason: "confirmed" });
        open();
        press("signup.confirmResend");
        await waitFor(() => expect(takeEmailProof).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it.each([
        ["team", "confirmEmail.why.team", "confirmEmail.done.team"],
        ["password", "confirmEmail.why.password", "confirmEmail.done.password"],
    ] as const)("says why it asks, and what is open once the link is pressed (%s)", (reason, why, now) => {
        const { rerender } = open(reason);
        expect(screen.getByText(why)).toBeTruthy();
        auth.user = { ...auth.user, app_metadata: {} };
        rerender(<ConfirmEmailDialog />);
        expect(screen.getByRole("heading").textContent).toBe("confirmEmail.done");
        expect(screen.getByText(now)).toBeTruthy();
        press("confirmEmail.done.close");
        expect(useConfirmEmailStore.getState().open).toBe(false);
    });
});
