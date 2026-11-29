import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loadStepUpMethods = vi.fn();
const proveWithPassword = vi.fn();
const sendStepUpEmailLink = vi.fn();
const proveWithPasskey = vi.fn();

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, vars?: Record<string, string>) => (vars?.email ? `${k}:${vars.email}` : k) }),
    useTextDir: () => "ltr",
}));
vi.mock("@/lib/step-up-client", () => ({
    loadStepUpMethods: () => loadStepUpMethods(),
    proveWithPassword: (password: string) => proveWithPassword(password),
    sendStepUpEmailLink: () => sendStepUpEmailLink(),
}));
vi.mock("@/lib/passkey-client", () => ({ proveWithPasskey: () => proveWithPasskey() }));

import { StepUpDialog } from "./step-up-dialog";

const onProven = vi.fn();
const onClose = vi.fn();

function open(purpose: "passkey" | "password" | "google" = "passkey") {
    render(<StepUpDialog purpose={purpose} onProven={onProven} onClose={onClose} />);
}

beforeEach(() => {
    loadStepUpMethods.mockResolvedValue({ password: true, passkey: true, email: "owner@shop.iq" });
    sendStepUpEmailLink.mockResolvedValue({ ok: true });
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("StepUpDialog", () => {
    it("checks the current password and hands over the proof", async () => {
        proveWithPassword.mockResolvedValueOnce({ ok: false, reason: "wrong" }).mockResolvedValueOnce({ ok: true, token: "tok" });
        open("password");
        expect(screen.getByText("stepup.why.password")).toBeTruthy();
        const input = await screen.findByTestId("step-up-password");
        fireEvent.change(input, { target: { value: "guess" } });
        fireEvent.click(screen.getByText("stepup.confirm"));
        expect((await screen.findByTestId("step-up-error")).textContent).toBe("stepup.wrong");
        expect(onProven).not.toHaveBeenCalled();

        fireEvent.change(input, { target: { value: "Layla2024!" } });
        fireEvent.click(screen.getByText("stepup.confirm"));
        await waitFor(() => expect(onProven).toHaveBeenCalledWith("tok"));
        expect(proveWithPassword).toHaveBeenLastCalledWith("Layla2024!");
    });

    it("offers the passkey alone when the account has no password, and stays quiet when the prompt is closed", async () => {
        loadStepUpMethods.mockResolvedValue({ password: false, passkey: true, email: "owner@shop.iq" });
        proveWithPasskey.mockResolvedValueOnce({ ok: false, reason: "cancelled" }).mockResolvedValueOnce({ ok: true, token: "pk-tok" });
        open();
        expect(await screen.findByText("stepup.passkeyOnly")).toBeTruthy();
        expect(screen.queryByTestId("step-up-password")).toBeNull();
        fireEvent.click(screen.getByText("stepup.usePasskey"));
        await waitFor(() => expect(proveWithPasskey).toHaveBeenCalledTimes(1));
        expect(screen.queryByTestId("step-up-error")).toBeNull();
        fireEvent.click(screen.getByText("stepup.usePasskey"));
        await waitFor(() => expect(onProven).toHaveBeenCalledWith("pk-tok"));
    });

    it("emails a link to an account with neither a password nor a passkey", async () => {
        loadStepUpMethods.mockResolvedValue({ password: false, passkey: false, email: "owner@shop.iq" });
        open();
        expect(await screen.findByText("stepup.noProof")).toBeTruthy();
        fireEvent.click(screen.getByText("stepup.sendLink:owner@shop.iq"));
        expect(await screen.findByText("stepup.linkSent:owner@shop.iq")).toBeTruthy();
        expect(onProven).not.toHaveBeenCalled();
    });

    it("offers the email link as a way out of a forgotten password", async () => {
        sendStepUpEmailLink.mockResolvedValueOnce({ ok: false, reason: "too_many" });
        open("password");
        fireEvent.click(await screen.findByText("stepup.forgot"));
        expect((await screen.findByTestId("step-up-error")).textContent).toBe("stepup.tooMany");
    });

    it("says, before it is sent, that the email link is a reset that signs the other devices out and takes the passkeys off", async () => {
        open("passkey");
        await screen.findByText("stepup.forgot");
        expect(screen.getByTestId("step-up-reset-note").textContent).toBe("stepup.resetNote");
    });

    it("says why when it is Google that is about to be linked", async () => {
        open("google");
        expect(screen.getByText("stepup.why.google")).toBeTruthy();
        expect(await screen.findByTestId("step-up-password")).toBeTruthy();
    });

    it("says it could not check, with a retry", async () => {
        loadStepUpMethods.mockRejectedValueOnce(new Error("offline"));
        open();
        fireEvent.click(await screen.findByText("stepup.retry"));
        expect(await screen.findByTestId("step-up-password")).toBeTruthy();
        expect(loadStepUpMethods).toHaveBeenCalledTimes(2);
    });

    it("closes on Not now", async () => {
        open();
        await screen.findByTestId("step-up-password");
        fireEvent.click(screen.getByText("stepup.later"));
        expect(onClose).toHaveBeenCalled();
    });
});
