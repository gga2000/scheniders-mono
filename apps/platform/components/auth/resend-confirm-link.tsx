"use client";

import { useState } from "react";
import { CheckCircle2, Mail } from "lucide-react";
import type { useAuthCaptcha } from "@/components/auth/auth-captcha";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { loginErrorKey, type LoginErrorKey } from "@/lib/login-errors";
import { reportError } from "@/lib/report-error";
import { sendSignupConfirmMail } from "@/lib/signup-confirm-mail";

/** Failures that say nothing about the address: the visitor's own network, check or pace. */
const SHOWN_FAILURES: ReadonlySet<LoginErrorKey> = new Set(["login.error.network", "login.error.captcha", "login.error.rateLimit"]);

/**
 * "Send me a new link" on the login page, for an owner whose sign-up link
 * expired. The answer is the same whether or not the address has an account
 * waiting to be confirmed, so it cannot be used to find out who signed up.
 */
export function ResendConfirmLink({
    email,
    checkEmail,
    captcha,
}: {
    email: string;
    /** Points at the email field when it cannot be sent to; false stops here. */
    checkEmail: () => boolean;
    captcha: Pick<ReturnType<typeof useAuthCaptcha>, "enabled" | "fresh" | "reset">;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const address = email.trim();
    const [sending, setSending] = useState(false);
    const [sentTo, setSentTo] = useState<string | null>(null);
    const [failure, setFailure] = useState<LoginErrorKey | null>(null);

    const attempt = async (): Promise<LoginErrorKey | null> => {
        const token = await captcha.fresh();
        if (captcha.enabled && !token) return "login.error.captcha";
        const error = await sendSignupConfirmMail(address, token);
        captcha.reset();
        if (!error) return null;
        // Supabase's per-address limit is hit only by an address that is
        // waiting for its link: answered like any other, a mail just went out.
        if (error.code === "over_email_send_rate_limit") return null;
        const key = loginErrorKey(error);
        if (SHOWN_FAILURES.has(key)) return key;
        reportError(error, { tags: { feature: "login-resend-confirm" } });
        return null;
    };

    const send = async () => {
        if (!checkEmail()) return;
        setFailure(null);
        setSending(true);
        try {
            const failed = await attempt();
            setFailure(failed);
            if (!failed) setSentTo(address);
        } catch (e) {
            reportError(e, { tags: { feature: "login-resend-confirm" } });
            setFailure("login.error.network");
        } finally {
            setSending(false);
        }
    };

    if (sentTo !== null && sentTo === address) {
        return (
            <p role="status" className="mt-3 flex items-start gap-2.5 rounded-2xl bg-[#E8F8E0] px-4 py-3">
                <CheckCircle2 className="mt-0.5 h-[18px] w-[18px] flex-shrink-0 text-green-600" aria-hidden />
                <span dir={dir} className="text-left text-[14px] leading-relaxed text-[#1E1E1E]">{t("login.resend.sent")}</span>
            </p>
        );
    }

    return (
        <div className="mt-3">
            <button
                type="button"
                onClick={send}
                disabled={sending}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E2DCCF] bg-white px-3 text-[13.5px] font-semibold text-[#1E1E1E] hover:border-[#1E1E1E] disabled:opacity-60 transition"
            >
                <Mail className="h-4 w-4" aria-hidden />
                <span dir={dir}>{t(sending ? "signup.confirmSending" : "login.resend.button")}</span>
            </button>
            {failure && (
                <p role="alert" dir={dir} className="mt-1.5 text-left text-[12.5px] text-[#B42318]">{t(failure)}</p>
            )}
        </div>
    );
}
