"use client";

import { AlertCircle, Loader2 } from "lucide-react";
import { GoogleMark } from "@scheniders/ui/google-mark";
import { OrDivider } from "@/components/auth/or-divider";
import { QuickButton } from "@/components/auth/quick-button";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { SignupGoogle } from "@/hooks/use-signup-google";

/** Sign-up with Google, over the form that asks for an email and a password. */
export function SignupGoogleDoor({ google, onPress }: { google: SignupGoogle; onPress: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div>
            <QuickButton onClick={onPress} disabled={google.leaving} testId="signup-google">
                {google.leaving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <GoogleMark />}
                <span dir={dir}>{t("signup.google.button")}</span>
            </QuickButton>
            {google.problem && (
                <p role="alert" className="mt-2.5 flex items-start gap-1.5 text-[13px] font-medium text-[#C81E33]" data-testid="signup-google-problem">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span dir={dir} className="text-left">{t(google.problem)}</span>
                </p>
            )}
            <OrDivider className="mt-5">{t("signup.google.or")}</OrDivider>
        </div>
    );
}
