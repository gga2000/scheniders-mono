// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const resend = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { resend } } }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }), useTextDir: () => "rtl" }));
vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));

import { ResendConfirmLink } from "./resend-confirm-link";

const captcha = { enabled: true, fresh: vi.fn(), reset: vi.fn() };
const show = (over: Partial<Parameters<typeof ResendConfirmLink>[0]> = {}) =>
    render(<ResendConfirmLink email=" owner@shop.iq " checkEmail={() => true} captcha={captcha} {...over} />);

beforeEach(() => {
    resend.mockReset().mockResolvedValue({ error: null });
    captcha.fresh.mockReset().mockResolvedValue("tok-1");
});
afterEach(cleanup);

describe("a new confirm link from the login page", () => {
    it("asks Supabase the way the sign-up page does", async () => {
        show();
        fireEvent.click(screen.getByRole("button"));
        await screen.findByText("login.resend.sent");
        expect(resend).toHaveBeenCalledWith({
            type: "signup",
            email: "owner@shop.iq",
            options: { captchaToken: "tok-1", emailRedirectTo: `${window.location.origin}/api/auth/callback?next=/orders` },
        });
    });

    it.each([
        ["the per-address limit", { status: 429, code: "over_email_send_rate_limit", message: "wait" }],
        ["a mail server failure", { status: 500, code: "unexpected_failure", message: "Error sending confirmation email" }],
    ])("answers %s as it answers an unknown address", async (_name, error) => {
        resend.mockResolvedValue({ error });
        show();
        fireEvent.click(screen.getByRole("button"));
        await screen.findByText("login.resend.sent");
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("says when the visitor asked too often, and keeps the button", async () => {
        resend.mockResolvedValue({ error: { status: 429, code: "over_request_rate_limit", message: "slow down" } });
        show();
        fireEvent.click(screen.getByRole("button"));
        await screen.findByText("login.error.rateLimit");
        expect(screen.getByRole("button")).toBeTruthy();
    });

    it("sends nothing without a usable email or a passed check", async () => {
        const first = show({ checkEmail: () => false });
        fireEvent.click(screen.getByRole("button"));
        expect(captcha.fresh).not.toHaveBeenCalled();
        first.unmount();

        captcha.fresh.mockResolvedValue(undefined);
        show();
        fireEvent.click(screen.getByRole("button"));
        await screen.findByText("login.error.captcha");
        expect(resend).not.toHaveBeenCalled();
    });
});
