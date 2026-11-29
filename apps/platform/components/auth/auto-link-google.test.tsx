import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GoogleLinkStart } from "@/lib/link-google-client";

const linkGoogle = vi.fn<(stepUpToken?: string) => Promise<GoogleLinkStart>>();
const toastError = vi.fn();
let search = "linkGoogle=1";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
    useSearchParams: () => new URLSearchParams(search),
    useRouter: () => ({ replace }),
    usePathname: () => "/settings",
}));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ user: { id: "u1" }, googleLinked: false, linkGoogle: (token?: string) => linkGoogle(token) }),
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: (...args: unknown[]) => toastError(...args) } }));
vi.mock("@/components/auth/step-up-dialog", () => ({
    StepUpDialog: ({ purpose, onProven }: { purpose: string; onProven: (token: string) => void }) => (
        <button data-testid="step-up-dialog" data-purpose={purpose} onClick={() => onProven("tok")}>
            prove
        </button>
    ),
}));

import { AutoLinkGoogle } from "./auto-link-google";

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    search = "linkGoogle=1";
});

describe("AutoLinkGoogle (the admin's Flow-A link)", () => {
    it("asks the employee to confirm it is them before Google, then links once with the proof", async () => {
        linkGoogle.mockResolvedValueOnce({ outcome: "step_up" }).mockResolvedValueOnce({ outcome: "redirecting" });
        render(<AutoLinkGoogle />);
        const dialog = await screen.findByTestId("step-up-dialog");
        expect(dialog.getAttribute("data-purpose")).toBe("google");
        fireEvent.click(dialog);
        await waitFor(() => expect(linkGoogle).toHaveBeenLastCalledWith("tok"));
        expect(linkGoogle).toHaveBeenCalledTimes(2);
    });

    it("says when the link cannot start, and does nothing without the parameter", async () => {
        linkGoogle.mockResolvedValueOnce({ outcome: "failed", message: null });
        render(<AutoLinkGoogle />);
        await waitFor(() => expect(toastError).toHaveBeenCalledWith("settings.signin.linkFailed", undefined));
        cleanup();

        search = "";
        render(<AutoLinkGoogle />);
        expect(linkGoogle).toHaveBeenCalledTimes(1);
    });
});

describe("AutoLinkGoogle after a Google link the auth server refused", () => {
    it("says so once, and takes the parameter off the address", async () => {
        search = "google_link=failed&tab=general";
        render(<AutoLinkGoogle />);
        await waitFor(() => expect(toastError).toHaveBeenCalledWith("settings.signin.linkRefused"));
        expect(toastError).toHaveBeenCalledTimes(1);
        expect(replace).toHaveBeenCalledWith("/settings?tab=general");
        expect(linkGoogle).not.toHaveBeenCalled();
    });

    it("says nothing without it", async () => {
        search = "";
        render(<AutoLinkGoogle />);
        await waitFor(() => expect(linkGoogle).not.toHaveBeenCalled());
        expect(toastError).not.toHaveBeenCalled();
        expect(replace).not.toHaveBeenCalled();
    });
});
