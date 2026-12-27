"use client";

import { GoogleMark } from "@scheniders/ui/google-mark";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { GOOGLE_HELD, SIGNUP_GOOGLE_PARAM } from "@/lib/signup-paths";

/** The Google account the shop will be made for, in place of the email and the password. */
export function SignupGoogleAccount({ email, onLetGo }: { email: string; onLetGo: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="rounded-2xl border border-[#E2DCCF] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(30,30,30,0.04)]" data-testid="signup-google-account">
            {/* Pressed before the page's code is there, the form only opens this page again: this keeps the account in its address. */}
            <input type="hidden" name={SIGNUP_GOOGLE_PARAM} value={GOOGLE_HELD} />
            <div className="flex items-center gap-3">
                <GoogleMark className="h-6 w-6 shrink-0" />
                <div className="min-w-0 flex-1">
                    <p dir={dir} className="text-left text-[13px] text-[#6B665C]">{t("signup.google.account")}</p>
                    <p className="truncate text-left text-[15px] font-semibold text-[#1E1E1E]" title={email}>{email}</p>
                </div>
            </div>
            <button
                type="button"
                onClick={onLetGo}
                data-testid="signup-google-change"
                className="mt-2 min-h-9 text-[13px] font-semibold text-[#1E1E1E] underline decoration-[#E5243B] decoration-2 underline-offset-4 hover:decoration-[#1E1E1E]"
            >
                <bdi>{t("signup.google.change")}</bdi>
            </button>
        </div>
    );
}
