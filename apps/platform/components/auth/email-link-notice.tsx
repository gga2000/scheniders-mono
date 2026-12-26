"use client";

import { useState } from "react";
import { CheckCircle2, Info, LogOut, Store, type LucideIcon } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStoreName } from "@/hooks/use-store-name";

/** What became of an email link that signed nobody in here (/login?link=…). */
export type EmailLinkOutcome = "used" | "old" | "confirmed";

const OUTCOMES: Record<EmailLinkOutcome, { text: string; box: string; Icon: LucideIcon; mark: string }> = {
    /** Used before or run out: most often a sign-up link confirmed on the phone and opened again on a computer. */
    used: { text: "login.linkUsed", box: "border-[#F1E3A6] bg-[#FFF9E0]", Icon: Info, mark: "text-[#A16207]" },
    /** The confirm link of an open shop, over a week old or mailed to an address the shop has left. */
    old: { text: "login.linkOld", box: "border-[#F1E3A6] bg-[#FFF9E0]", Icon: Info, mark: "text-[#A16207]" },
    /** The confirm link of an open shop did its work. It lets nobody in (lib/auth/unproven-email.ts). */
    confirmed: { text: "login.linkConfirmed", box: "border-[#BFE5C6] bg-[#E8F8E0]", Icon: CheckCircle2, mark: "text-green-600" },
};

export function readEmailLinkOutcome(search: string): EmailLinkOutcome | null {
    const link = new URLSearchParams(search).get("link");
    return link === "used" || link === "old" || link === "confirmed" ? link : null;
}

/**
 * Login opened from an email link: says what became of the link, and when
 * this browser is still signed in to an account (another shop, say), names it
 * and lets the owner pick instead of carrying them into it.
 */
export function EmailLinkNotice({ link, onContinue }: { link: EmailLinkOutcome; onContinue: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { user, tenantId, signOut } = useAuth();
    const { data: storeName } = useStoreName(user ? tenantId : null);
    const [signingOut, setSigningOut] = useState(false);

    const switchAccount = async () => {
        setSigningOut(true);
        try {
            await signOut();
        } finally {
            setSigningOut(false);
        }
    };

    const { text, box, Icon, mark } = OUTCOMES[link];
    return (
        <div role="status" className={`mt-6 rounded-2xl border px-4 py-3.5 ${box}`} data-testid="login-email-link">
            <div className="flex items-start gap-3">
                <Icon className={`mt-0.5 h-[18px] w-[18px] flex-shrink-0 ${mark}`} aria-hidden />
                <p dir={dir} className="text-left text-[14px] leading-relaxed text-[#1E1E1E]">{t(text)}</p>
            </div>
            {user && (
                <div className="mt-3 rounded-xl border border-[#ECE8DD] bg-white p-3" data-testid="login-email-link-signed-in">
                    <p dir={dir} className="text-left text-[12.5px] text-[#8A847A]">{t("login.linkUsed.signedIn")}</p>
                    <div className="mt-2 flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1E1E1E] text-[#E5243B]">
                            <Store className="h-4 w-4" aria-hidden />
                        </span>
                        <div className="min-w-0">
                            {storeName && <p className="truncate text-[14px] font-semibold text-[#1E1E1E]">{storeName}</p>}
                            <p dir="ltr" className="truncate text-left text-[13px] text-[#5F5A52]">{user.email}</p>
                        </div>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                            type="button"
                            onClick={switchAccount}
                            disabled={signingOut}
                            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1E1E1E] px-3 text-[13.5px] font-semibold text-white hover:bg-black disabled:opacity-60 transition"
                            data-testid="login-email-link-switch"
                        >
                            <LogOut className="h-4 w-4 text-[#E5243B]" aria-hidden />
                            <span dir={dir}>{t("login.linkUsed.switch")}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onContinue}
                            disabled={signingOut}
                            className="h-11 rounded-xl border border-[#E2DCCF] bg-white px-3 text-[13.5px] font-semibold text-[#1E1E1E] hover:border-[#1E1E1E] disabled:opacity-60 transition"
                            data-testid="login-email-link-continue"
                        >
                            <span dir={dir}>{t("login.linkUsed.continue")}</span>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
