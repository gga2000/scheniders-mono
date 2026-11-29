import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const registerPasskey = vi.fn();
const toastSuccess = vi.fn();

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, locale: "en" }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: (...args: unknown[]) => toastSuccess(...args), error: vi.fn() } }));
vi.mock("@/lib/passkey-client", () => ({
    devicePasskeyAvailable: async () => true,
    listPasskeys: async () => [],
    deletePasskey: vi.fn(),
    registerPasskey: (token?: string) => registerPasskey(token),
}));
// The dialog itself is step-up-dialog.test.tsx's; here it proves at once.
vi.mock("@/components/auth/step-up-dialog", () => ({
    StepUpDialog: ({ onProven }: { onProven: (token: string) => void }) => (
        <button type="button" data-testid="prove" onClick={() => onProven("tok")}>
            prove
        </button>
    ),
}));

import { PasskeyRows } from "./passkey-rows";

beforeEach(() => {
    registerPasskey.mockReset();
});

afterEach(cleanup);

describe("PasskeyRows (audit A-03)", () => {
    it("asks the owner to confirm it is them, then turns fingerprint sign-in on with that proof", async () => {
        registerPasskey.mockResolvedValueOnce({ ok: false, reason: "step_up" }).mockResolvedValueOnce({ ok: true });
        render(<PasskeyRows />);
        fireEvent.click(await screen.findByText("settings.signin.passkeyAdd"));
        fireEvent.click(await screen.findByTestId("prove"));
        await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("settings.signin.passkeyAdded"));
        expect(registerPasskey.mock.calls).toEqual([[undefined], ["tok"]]);
        expect(screen.queryByTestId("prove")).toBeNull();
    });

    it("keeps the proof for the next press when the device prompt did not open", async () => {
        registerPasskey
            .mockResolvedValueOnce({ ok: false, reason: "step_up" })
            .mockResolvedValueOnce({ ok: false, reason: "cancelled" })
            .mockResolvedValueOnce({ ok: true });
        render(<PasskeyRows />);
        fireEvent.click(await screen.findByText("settings.signin.passkeyAdd"));
        fireEvent.click(await screen.findByTestId("prove"));
        await waitFor(() => expect(registerPasskey).toHaveBeenCalledTimes(2));
        fireEvent.click(screen.getByText("settings.signin.passkeyAdd"));
        await waitFor(() => expect(registerPasskey).toHaveBeenCalledTimes(3));
        expect(registerPasskey.mock.calls[2]).toEqual(["tok"]);
    });
});
