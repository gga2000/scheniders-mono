import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OtherSignIn } from "@/lib/sign-in-identities";

const loadOtherSignIns = vi.fn<() => Promise<OtherSignIn[]>>();
const removeSignIn = vi.fn();

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string) => k }),
    useTextDir: () => "ltr",
}));
vi.mock("@/lib/sign-in-identities", () => ({
    loadOtherSignIns: () => loadOtherSignIns(),
    removeSignIn: (identity: unknown) => removeSignIn(identity),
}));

import { ResetOtherSignIns } from "./reset-other-sign-ins";

function google(removable = true, usesAccountEmail = false): OtherSignIn {
    const identity = { id: "g1", identity_id: "g1", user_id: "u1", provider: "google", identity_data: { email: "someone@gmail.com" } };
    return { identity, provider: "google", account: "someone@gmail.com", addedAt: "2026-11-28T10:00:00Z", removable, usesAccountEmail };
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("ResetOtherSignIns (after a forgot-password reset)", () => {
    it("lists a linked Google account, says plainly to remove what the owner did not add, and removes it", async () => {
        const linked = google();
        loadOtherSignIns.mockResolvedValueOnce([linked]).mockResolvedValueOnce([]);
        removeSignIn.mockResolvedValueOnce({ ok: true });
        render(<ResetOtherSignIns />);
        expect(await screen.findByText("Google")).toBeTruthy();
        expect(screen.getByText("someone@gmail.com")).toBeTruthy();
        expect(screen.getByText("pwreset.done.otherBody")).toBeTruthy();

        fireEvent.click(screen.getByText("pwreset.done.otherRemove"));
        await waitFor(() => expect(removeSignIn).toHaveBeenCalledWith(linked.identity));
        // Read again after the removal: nothing left, so nothing shown.
        await waitFor(() => expect(screen.queryByTestId("other-sign-ins")).toBeNull());
        expect(loadOtherSignIns).toHaveBeenCalledTimes(2);
    });

    it("says so when the removal is refused, and keeps the row", async () => {
        loadOtherSignIns.mockResolvedValue([google()]);
        removeSignIn.mockResolvedValueOnce({ ok: false, message: "network" });
        render(<ResetOtherSignIns />);
        fireEvent.click(await screen.findByText("pwreset.done.otherRemove"));
        expect((await screen.findByRole("alert")).textContent).toBe("pwreset.done.otherRemoveFailed");
        expect(screen.getByText("Google")).toBeTruthy();
    });

    it("offers no Remove for the account's only way in", async () => {
        loadOtherSignIns.mockResolvedValue([google(false)]);
        render(<ResetOtherSignIns />);
        expect(await screen.findByText("pwreset.done.otherOnly")).toBeTruthy();
        expect(screen.queryByText("pwreset.done.otherRemove")).toBeNull();
    });

    it("offers no Remove for the owner's own Google account, and says it uses the account's email", async () => {
        loadOtherSignIns.mockResolvedValue([google(false, true)]);
        render(<ResetOtherSignIns />);
        expect(await screen.findByText("pwreset.done.otherAccountEmail")).toBeTruthy();
        expect(screen.queryByText("pwreset.done.otherRemove")).toBeNull();
        expect(screen.queryByText("pwreset.done.otherOnly")).toBeNull();
    });

    it("shows nothing for an account with no other way in", async () => {
        loadOtherSignIns.mockResolvedValue([]);
        render(<ResetOtherSignIns />);
        await waitFor(() => expect(loadOtherSignIns).toHaveBeenCalled());
        await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
        expect(screen.queryByTestId("other-sign-ins")).toBeNull();
    });

    it("says it could not check, with a retry", async () => {
        loadOtherSignIns.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([google()]);
        render(<ResetOtherSignIns />);
        expect((await screen.findByRole("alert")).textContent).toBe("pwreset.done.otherFailed");
        fireEvent.click(screen.getByText("pwreset.done.otherRetry"));
        expect(await screen.findByText("Google")).toBeTruthy();
    });
});
