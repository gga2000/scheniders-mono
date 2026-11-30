import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GoogleLinkStart } from "@/lib/link-google-client";

const linkGoogle = vi.fn<(stepUpToken?: string) => Promise<GoogleLinkStart>>();
const toastError = vi.fn();

vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ user: { email: "owner@shop.iq" }, googleLinked: false, linkGoogle: (token?: string) => linkGoogle(token) }),
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: (...args: unknown[]) => toastError(...args) } }));
vi.mock("@/components/settings/passkey-rows", () => ({ PasskeyRows: () => null }));
vi.mock("@/components/auth/step-up-dialog", () => ({
    StepUpDialog: ({ purpose, onProven, onClose }: { purpose: string; onProven: (token: string) => void; onClose: () => void }) => (
        <div data-testid="step-up-dialog" data-purpose={purpose}>
            <button onClick={() => onProven("tok")}>prove</button>
            <button onClick={onClose}>close</button>
        </div>
    ),
}));

import { AccountLinkingCard } from "./account-linking-card";

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("AccountLinkingCard: Connect Google", () => {
    it("asks the owner to confirm it is them, then links with that proof", async () => {
        linkGoogle.mockResolvedValueOnce({ outcome: "step_up" }).mockResolvedValueOnce({ outcome: "redirecting" });
        render(<AccountLinkingCard />);
        fireEvent.click(screen.getByText("settings.signin.connect"));
        const dialog = await screen.findByTestId("step-up-dialog");
        expect(dialog.getAttribute("data-purpose")).toBe("google");
        expect(linkGoogle).toHaveBeenLastCalledWith(undefined);

        fireEvent.click(screen.getByText("prove"));
        await waitFor(() => expect(linkGoogle).toHaveBeenLastCalledWith("tok"));
        expect(screen.queryByTestId("step-up-dialog")).toBeNull();
        expect(toastError).not.toHaveBeenCalled();
    });

    it("goes straight to Google when no proof is needed, and says when linking fails", async () => {
        linkGoogle.mockResolvedValueOnce({ outcome: "failed", message: "Manual linking is disabled" });
        render(<AccountLinkingCard />);
        fireEvent.click(screen.getByText("settings.signin.connect"));
        await waitFor(() => expect(toastError).toHaveBeenCalledWith("settings.signin.linkFailed", "Manual linking is disabled"));
        expect(screen.queryByTestId("step-up-dialog")).toBeNull();
        expect(screen.getByText("settings.signin.connect")).toBeTruthy();
    });
});
